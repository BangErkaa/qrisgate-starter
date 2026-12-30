# QrisGate Starter (Open Source)

**QrisGate Starter** adalah kerangka awal (*open-source starter kit*) untuk membangun **Payment Gateway QRIS Mandiri (Non-Custodial)** berbasis **Next.js 16 (App Router) + TypeScript + Prisma + PostgreSQL**.

Cocok dipakai belajar, di-self-host untuk bot Telegram/WhatsApp/toko digital sendiri, maupun di-*fork* dan dikembangkan lebih jauh sesuai kebutuhan proyek Anda.

> **Penting (Non-Custodial):** Perangkat lunak ini tidak menampung atau menyimpan dana pihak ketiga. Seluruh dana pembayaran QRIS tetap langsung masuk ke rekening merchant Anda sendiri — QrisGate hanya membuat QRIS dinamis, mencocokkan mutasi masuk, dan mengirim webhook ke aplikasi Anda.

---

## Fitur Utama (Versi Starter)

- **Engine EMVCo QRIS Statis → Dinamis (`src/lib/qris.ts`)**
  - Parsing & validasi struktur TLV EMVCo + checksum `CRC16-CCITT`.
  - Otomatis mengubah QRIS statis (`Tag 01 = 11`) menjadi QRIS dinamis (`Tag 01 = 12`) dengan nominal terkunci (`Tag 54`) + kode unik anti-tabrakan.
- **Mode Tanpa HP — GoPay Merchant (Akun Kasir via OTP)**
  - Login menggunakan nomor HP akun Kasir GoPay Merchant + OTP.
  - Sesi disimpan terenkripsi **AES-256-GCM** dengan *smart background poller* (hanya memantau mutasi saat ada tagihan `PENDING`).
- **Mode Notifikasi HP Android (Bank & e-Wallet)**
  - Endpoint ingest `POST /api/v1/ingest/notification` dengan autentikasi `X-Device-Key` (disimpan sebagai hash SHA-256).
  - Parser notifikasi pembayaran masuk (BCA Merchant, DANA Bisnis, Livin' Merchant, BNI, BRI, dll) dengan filter anti-promo/gagal/OTP.
- **Rekonsiliasi 3 Lapis Berbasis PostgreSQL (`src/lib/reconciler.ts`)**
  - `pg_advisory_xact_lock` per gateway untuk alokasi kode unik tanpa tabrakan.
  - Pencocokan nominal presisi, jendela waktu aktif QRIS, serta *single-claim constraint* di level database (`UNIQUE(gatewayId, providerTxId)` & `matchedMutationId @unique`).
- **REST API & Signed Webhooks (`HMAC-SHA256`)**
  - API pembuatan & cek status pembayaran (`/api/v1/payments`).
  - Pengiriman webhook bertanda tangan `X-QrisGate-Signature` + `X-QrisGate-Timestamp`, SSRF Guard, dan retry otomatis *exponential backoff*.
- **Simulator Bawaan**
  - Uji alur pembuatan QRIS, simulasi mutasi masuk, dan uji penerimaan webhook secara lokal tanpa uang sungguhan.
- **Siap Jalan di Lokal, VPS, maupun Panel Pterodactyl (`index.js`)**

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack) & React 19
- **Bahasa:** TypeScript
- **Styling:** Tailwind CSS v4
- **Database & ORM:** PostgreSQL 16 + Prisma 6
- **Testing:** Vitest (`npm test`)

---

## Cara Menjalankan di Lokal

### 1. Clone & Install Dependensi
```bash
git clone https://github.com/BangErkaa/qrisgate-starter.git
cd qrisgate-starter
npm install
```

### 2. Siapkan Database PostgreSQL
Anda bisa memakai Docker bawaan:
```bash
docker compose up -d
```
Atau gunakan PostgreSQL cloud gratis seperti [Neon.tech](https://neon.tech) / [Supabase](https://supabase.com).

### 3. Buat File `.env`
Salin `.env.example` menjadi `.env`:
```bash
cp .env.example .env
```
Lalu isi `DATABASE_URL` dan buat `ENCRYPTION_KEY` acak 64 karakter hex:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 4. Sinkronisasi Skema Database & Jalankan Server
```bash
npx prisma generate
npx prisma db push
npm run dev
```
Buka `http://localhost:3000` di browser Anda!

---

## Cara Menjalankan di Panel Pterodactyl (Node.js 22)

Repo ini sudah menyertakan `index.js` khusus untuk panel Pterodactyl:
1. Hubungkan repository ini ke server Node.js 22 di Pterodactyl.
2. Buat file `.env` di File Manager (salin dari `.env.example` dan isi `DATABASE_URL` PostgreSQL + `ENCRYPTION_KEY`).
3. Set Startup Command menjadi:
   ```bash
   node index.js
   ```
4. Klik **Start** — `index.js` otomatis menginstal dependensi build, menjalankan `prisma generate` & `prisma db push`, membangun bundle produksi (`next build`), dan menyalakan server pada `SERVER_PORT`.

---

## Contoh Integrasi REST API

Buat tagihan QRIS dinamis dari bot/backend Anda:
```bash
curl -X POST http://localhost:3000/api/v1/payments \
  -H "Authorization: Bearer qg_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "reference": "ORDER-1001",
    "amount": 25000
  }'
```

---

## Ide Pengembangan Lanjutan

Versi **Starter** ini sengaja dibuat ramping agar mudah dipelajari dan dimodifikasi. Beberapa ide yang bisa Anda kembangkan sendiri:
- Menambahkan adaptor portal merchant lain (ShopeePay Partner, Grab Merchant, dll).
- Menambahkan sistem paket langganan / multi-tenant billing & voucher redeem.
- Menambahkan verifikasi OTP Email, Reset Kata Sandi, dan 2FA TOTP.
- Menambahkan Rate Limiting, Security Headers, dan Cloudflare Tunnel.

---

## Lisensi & Disclaimer

Dirilis di bawah lisensi **MIT** — bebas digunakan, dimodifikasi, dan dikembangkan kembali. Pengembang tidak bertanggung jawab atas segala bentuk penyalahgunaan perangkat lunak ini untuk aktivitas yang melanggar hukum.
