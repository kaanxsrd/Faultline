import { AlertTriangle, CheckCircle2, Info, Wrench, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UptimeBars } from "@/components/charts";
import { LiveRefresh } from "@/components/live-refresh";
import { LogoMark } from "@/components/logo";
import { StatusDot } from "@/components/status-dot";
import { ThemeToggle } from "@/components/theme-toggle";
import { statusPageData } from "@/lib/status";
import { cn, formatUptime, timeAgo } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const data = await statusPageData((await params).slug);
  return { title: data ? `${data.title} status` : "Status" };
}

const OVERALL = {
  operational: {
    text: "All systems operational",
    icon: CheckCircle2,
    cls: "bg-up/10 border-up/30 text-up",
  },
  degraded: {
    text: "Some systems are having problems",
    icon: AlertTriangle,
    cls: "bg-late/10 border-late/40 text-[color-mix(in_oklch,var(--late)_70%,var(--foreground))]",
  },
  outage: { text: "Major outage", icon: XCircle, cls: "bg-down/10 border-down/30 text-down" },
  maintenance: {
    text: "Scheduled maintenance",
    icon: Wrench,
    cls: "bg-primary/10 border-primary/30 text-primary",
  },
};

const SEVERITY = {
  info: { icon: Info, cls: "text-muted-foreground" },
  maintenance: { icon: Wrench, cls: "text-primary" },
  degraded: { icon: AlertTriangle, cls: "text-late" },
  outage: { icon: XCircle, cls: "text-down" },
};

export default async function StatusPage({ params }: { params: Params }) {
  const data = await statusPageData((await params).slug);
  if (!data) notFound();
  const o = OVERALL[data.overall];
  const active = data.notices.filter((n) => !n.resolvedAt);
  const past = data.notices.filter((n) => n.resolvedAt);

  return (
    <div className="min-h-dvh">
      <LiveRefresh seconds={30} />
      <div className="mx-auto max-w-3xl px-5 py-12">
        <header className="mb-10 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{data.title}</h1>
            {data.description && <p className="text-muted-foreground mt-1">{data.description}</p>}
          </div>
          <ThemeToggle />
        </header>

        <div
          className={cn("flex items-center gap-3 rounded-xl border px-5 py-4 font-medium", o.cls)}
        >
          <o.icon className="size-5" />
          {o.text}
        </div>

        {active.length > 0 && (
          <div className="mt-6 grid gap-3">
            {active.map((n) => {
              const s = SEVERITY[n.severity];
              return (
                <div key={n.id} className="bg-card rounded-xl border px-5 py-4">
                  <div className="flex items-center gap-2 font-medium">
                    <s.icon className={cn("size-4", s.cls)} />
                    {n.title}
                  </div>
                  {n.body && (
                    <p className="text-muted-foreground mt-1.5 text-sm whitespace-pre-wrap">
                      {n.body}
                    </p>
                  )}
                  <p className="text-muted-foreground mt-2 text-xs">
                    Posted {timeAgo(n.createdAt)}
                  </p>
                </div>
              );
            })}
          </div>
        )}

        <section className="bg-card mt-8 rounded-xl border">
          <div className="text-muted-foreground flex justify-between border-b px-5 py-3 text-xs">
            <span>Components</span>
            <span>Last 90 days</span>
          </div>
          {data.components.length === 0 && (
            <p className="text-muted-foreground px-5 py-6 text-sm">No components are listed yet.</p>
          )}
          <ul className="divide-y">
            {data.components.map((c) => (
              <li key={c.slug} className="px-5 py-4">
                <div className="mb-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <StatusDot
                      status={
                        c.status === "down" ? "down" : c.status === "paused" ? "paused" : "up"
                      }
                      pulse={c.status === "down"}
                    />
                    <span className="font-medium">{c.name}</span>
                  </div>
                  <span className="text-muted-foreground text-sm tabular-nums">
                    {c.status === "down" ? (
                      <span className="text-down font-medium">Down</span>
                    ) : (
                      `${formatUptime(c.uptime)} uptime`
                    )}
                  </span>
                </div>
                <UptimeBars days={c.days} />
              </li>
            ))}
          </ul>
        </section>

        {past.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 text-sm font-semibold">Past notices</h2>
            <ul className="grid gap-3">
              {past.map((n) => (
                <li key={n.id} className="border-l-2 pl-4">
                  <div className="text-sm font-medium">{n.title}</div>
                  {n.body && <p className="text-muted-foreground mt-0.5 text-sm">{n.body}</p>}
                  <p className="text-muted-foreground mt-1 text-xs">
                    {new Date(n.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    · resolved {timeAgo(n.resolvedAt)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="text-muted-foreground mt-14 flex items-center justify-between text-xs">
          <span>Updated {timeAgo(data.updatedAt)}</span>
          <Link href="/" className="hover:text-foreground inline-flex items-center gap-1.5">
            <LogoMark className="size-4" /> Powered by Faultline
          </Link>
        </footer>
      </div>
    </div>
  );
}
