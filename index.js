/**
 * QrisGate Pterodactyl / Node.js Entrypoint
 *
 * Designed for Pterodactyl Node.js Eggs (e.g. Bimxyz) whose default startup
 * runs `node index.js`. Automatically:
 *  1. Loads .env from project root
 *  2. Validates DATABASE_URL & ENCRYPTION_KEY
 *  3. Generates Prisma Client & syncs PostgreSQL schema
 *  4. Builds Next.js production bundle if `.next/BUILD_ID` does not exist yet
 *  5. Starts Next.js listening on 0.0.0.0:${SERVER_PORT || PORT || 3000}
 */

const fs = require("fs");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function runSyncOrExit(cmd, args, label) {
  console.log(`[QrisGate] ${label}...`);
  const result = spawnSync(cmd, args, {
    stdio: "inherit",
    env: process.env,
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    console.error(`[QrisGate] Gagal pada tahap: ${label} (exit ${result.status})`);
    process.exit(result.status ?? 1);
  }
}

loadDotEnv(path.join(__dirname, ".env"));

const port = process.env.SERVER_PORT || process.env.PORT || "3000";
const host = process.env.HOST || "0.0.0.0";

if (!process.env.DATABASE_URL) {
  console.error(
    "\n[QrisGate] ERROR: DATABASE_URL belum diisi!\n" +
      "Buat file .env di File Manager panel (salin dari .env.example) dan isi DATABASE_URL PostgreSQL dari Neon.tech / Supabase.\n"
  );
  process.exit(1);
}

if (!process.env.ENCRYPTION_KEY || !/^[0-9a-fA-F]{64}$/.test(process.env.ENCRYPTION_KEY)) {
  console.error(
    "\n[QrisGate] ERROR: ENCRYPTION_KEY belum valid (wajib 64 karakter hex / 32 byte).\n" +
      "Buat dengan: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"\n"
  );
  process.exit(1);
}

const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";

// 0. Ensure dependencies (including build deps) are installed on Pterodactyl
const hasNext = fs.existsSync(path.join(__dirname, "node_modules", "next"));
const hasTailwindTurbopack = fs.existsSync(
  path.join(__dirname, "node_modules", "@tailwindcss", "turbopack")
);
const hasTypescript = fs.existsSync(
  path.join(__dirname, "node_modules", "typescript")
);

if (!hasNext || !hasTailwindTurbopack || !hasTypescript) {
  console.log("[QrisGate] Menginstal dependensi & paket build (npm install)...");
  const installRes = spawnSync(
    npmCmd,
    ["install", "--include=dev", "--no-audit", "--no-fund"],
    {
      stdio: "inherit",
      env: { ...process.env, NODE_ENV: "development" },
      shell: process.platform === "win32",
    }
  );
  if (installRes.status !== 0) {
    console.error(`[QrisGate] npm install gagal (exit ${installRes.status})`);
    process.exit(installRes.status ?? 1);
  }
}

// 1. Ensure Prisma Client is generated
const prismaClientDir = path.join(__dirname, "node_modules", ".prisma", "client");
if (!fs.existsSync(prismaClientDir)) {
  runSyncOrExit(npxCmd, ["prisma", "generate"], "Generating Prisma Client");
}

// 2. Sync schema to PostgreSQL unless explicitly skipped
if (process.env.SKIP_DB_PUSH !== "true") {
  runSyncOrExit(
    npxCmd,
    ["prisma", "db", "push", "--skip-generate"],
    "Sinkronisasi skema PostgreSQL"
  );
}

// 3. Build Next.js production bundle automatically on first boot
const buildIdPath = path.join(__dirname, ".next", "BUILD_ID");
if (!fs.existsSync(buildIdPath)) {
  runSyncOrExit(npxCmd, ["next", "build"], "Membangun Next.js production bundle (pertama kali)");
}

// 4. Start Next.js server bound to 0.0.0.0 and Pterodactyl SERVER_PORT
console.log(`[QrisGate] Menjalankan server di http://${host}:${port} ...`);
const server = spawn(npxCmd, ["next", "start", "-H", host, "-p", String(port)], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
  },
  shell: process.platform === "win32",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.kill(signal);
  });
}

server.on("exit", (code) => {
  process.exit(code ?? 0);
});
