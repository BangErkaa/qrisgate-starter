import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ConsoleShell } from "@/components/ConsoleShell";

async function AuthenticatedConsole({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <ConsoleShell
      user={{
        email: user.email,
        username: user.username,
      }}
    >
      {children}
    </ConsoleShell>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-xs text-slate-500">
          Memuat QrisGate Console...
        </div>
      }
    >
      <AuthenticatedConsole>{children}</AuthenticatedConsole>
    </Suspense>
  );
}
