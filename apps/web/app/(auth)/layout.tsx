import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="bg-grid relative flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="from-background to-background pointer-events-none absolute inset-0 bg-gradient-to-b via-transparent" />
      <Link href="/" className="relative mb-8">
        <Logo className="text-lg" />
      </Link>
      <div className="bg-card relative w-full max-w-sm rounded-2xl border p-7 shadow-xl shadow-black/5">
        {children}
      </div>
    </div>
  );
}
