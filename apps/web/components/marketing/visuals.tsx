import { cn } from "@/lib/utils";

/** Static product visuals for the home page and the README images. */

function Window({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-code overflow-hidden rounded-xl border border-white/10 shadow-2xl shadow-black/30",
        className,
      )}
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="ml-2 font-mono text-[11px] text-zinc-500">{title}</span>
      </div>
      {children}
    </div>
  );
}

export function TerminalVisual({ className }: { className?: string }) {
  return (
    <Window title="crontab · mac-mini" className={className}>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-6 text-zinc-300">
        <span className="text-zinc-500"># every Monday at 03:00</span>
        {"\n"}
        <span className="text-zinc-500">$</span> faultline run model-training -- bun run train:model
        {"\n"}
        <span className="text-zinc-500">→ 412 new samples, training…</span>
        {"\n"}
        <span className="text-zinc-500">→ epoch 3/3 · f1 0.947</span>
        {"\n"}
        <span className="text-red-400">error: release upload failed: 502 Bad Gateway</span>
        {"\n"}
        <span className="text-zinc-500">faultline: </span>
        <span className="text-red-400">exit 1</span>
        <span className="text-zinc-500"> in 284.1s, reported to model-training</span>
      </pre>
    </Window>
  );
}

/** An alert as it lands in a staff channel. Styled after Faultline, not after any chat app. */
export function AlertCard({
  tone,
  label,
  title,
  lines,
  className,
}: {
  tone: "down" | "primary" | "up";
  label: string;
  title: string;
  lines: React.ReactNode[];
  className?: string;
}) {
  const bar = { down: "bg-down", primary: "bg-primary", up: "bg-up" }[tone];
  return (
    <div
      className={cn(
        "bg-card relative overflow-hidden rounded-xl border py-3.5 pr-4 pl-5 shadow-lg shadow-black/5",
        className,
      )}
    >
      <span className={cn("absolute inset-y-0 left-0 w-1", bar)} />
      <div className="text-muted-foreground flex items-center justify-between text-[11px] font-medium">
        <span>{label}</span>
        <span className="font-mono">#staff-alerts</span>
      </div>
      <div className="mt-1 text-sm font-semibold">{title}</div>
      <div className="text-muted-foreground mt-1.5 grid gap-0.5 text-xs">
        {lines.map((l, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static content.
          <div key={i}>{l}</div>
        ))}
      </div>
    </div>
  );
}

export function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-xl min-w-0 px-2 sm:px-0">
      <div className="bg-primary/25 dark:bg-primary/15 absolute -inset-10 -z-10 rounded-full blur-3xl" />
      <TerminalVisual />
      <AlertCard
        tone="down"
        label="Monitor down"
        title="Weekly model training"
        lines={[
          "The job reported a failure.",
          "Schedule: Mondays at 03:00 (Europe/Istanbul)",
          <code key="c" className="font-mono">
            error: release upload failed: 502 Bad Gateway
          </code>,
        ]}
        className="relative -mt-1 ml-auto w-[94%] sm:w-[88%] lg:-mr-6"
      />
      <AlertCard
        tone="primary"
        label="New issue"
        title="VANTE-41 · TypeError: Cannot read properties of null (reading 'roles')"
        lines={[
          <code key="c" className="font-mono">
            resolveTarget (apps/mainframe/src/app/commands/(staff)/promote.ts:41)
          </code>,
          "bot mainframe · command promote · 37 events",
        ]}
        className="relative -mt-3 mr-auto w-[94%] sm:w-[88%] lg:-ml-6"
      />
    </div>
  );
}
