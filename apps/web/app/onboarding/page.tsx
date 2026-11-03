import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { requireSession } from "@/lib/session";
import { OnboardingForm } from "./form";

export const metadata: Metadata = { title: "Set up" };
export const dynamic = "force-dynamic";

export default async function Onboarding() {
  const session = await requireSession("/onboarding");
  return (
    <div className="bg-grid flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <Link href="/" className="mb-8">
        <Logo className="text-lg" />
      </Link>
      <div className="bg-card w-full max-w-md rounded-2xl border p-7 shadow-xl shadow-black/5">
        <h1 className="text-lg font-semibold tracking-tight">Set up your workspace</h1>
        <p className="text-muted-foreground mt-1 mb-6 text-sm">
          One organization, one project. The next page shows the DSN to paste into your app.
        </p>
        <OnboardingForm defaultOrg={`${session.user.name.split(" ")[0] ?? "My"}'s team`} />
      </div>
    </div>
  );
}
