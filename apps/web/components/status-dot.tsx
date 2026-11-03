import { cn } from "@/lib/utils";

const colors = {
  up: "bg-up text-up",
  down: "bg-down text-down",
  late: "bg-late text-late",
  new: "bg-muted-foreground/40 text-muted-foreground",
  paused: "bg-muted-foreground/40 text-muted-foreground",
};

export function StatusDot({
  status,
  pulse,
  className,
}: {
  status: keyof typeof colors;
  pulse?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        colors[status],
        pulse && "animate-pulse-dot",
        className,
      )}
    />
  );
}
