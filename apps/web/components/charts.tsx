import { cn } from "@/lib/utils";

/** A tiny bar sparkline: one bar per bucket. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const max = Math.max(1, ...values);
  const w = 3;
  const gap = 1;
  const h = 24;
  return (
    <svg
      viewBox={`0 0 ${values.length * (w + gap)} ${h}`}
      preserveAspectRatio="none"
      className={cn("text-primary h-6 w-24", className)}
      aria-hidden
    >
      {values.map((v, i) => {
        const bh = v === 0 ? 1 : Math.max(2, (v / max) * h);
        return (
          <rect
            // biome-ignore lint/suspicious/noArrayIndexKey: buckets are positional.
            key={i}
            x={i * (w + gap)}
            y={h - bh}
            width={w}
            height={bh}
            rx={0.5}
            className={v === 0 ? "fill-muted-foreground/20" : "fill-current"}
          />
        );
      })}
    </svg>
  );
}

/** Event volume over time, with labelled ends. */
export function BarChart({
  values,
  labels,
  className,
  height = 120,
}: {
  values: number[];
  labels?: [string, string];
  className?: string;
  height?: number;
}) {
  const max = Math.max(1, ...values);
  return (
    <div className={className}>
      <div className="flex items-end gap-[2px]" style={{ height }}>
        {values.map((v, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: buckets are positional.
            key={i}
            title={`${v} events`}
            className={cn(
              "flex-1 rounded-t-[2px]",
              v === 0 ? "bg-muted" : "bg-primary/80 hover:bg-primary",
            )}
            style={{ height: `${v === 0 ? 2 : Math.max(4, (v / max) * 100)}%` }}
          />
        ))}
      </div>
      {labels && (
        <div className="text-muted-foreground mt-2 flex justify-between font-mono text-[10px]">
          <span>{labels[0]}</span>
          <span>{labels[1]}</span>
        </div>
      )}
    </div>
  );
}

const dayColor = {
  up: "bg-up",
  partial: "bg-late",
  down: "bg-down",
  nodata: "bg-muted",
};

/** Ninety days of uptime, one bar per day. */
export function UptimeBars({
  days,
  className,
}: {
  days: { date: string; state: keyof typeof dayColor; downMinutes: number }[];
  className?: string;
}) {
  return (
    <div className={cn("flex h-8 items-stretch gap-[2px]", className)}>
      {days.map((d) => (
        <div
          key={d.date}
          title={`${d.date}: ${d.state === "nodata" ? "no data" : d.downMinutes ? `${d.downMinutes} min down` : "no downtime"}`}
          className={cn("flex-1 rounded-[2px] opacity-90 hover:opacity-100", dayColor[d.state])}
        />
      ))}
    </div>
  );
}
