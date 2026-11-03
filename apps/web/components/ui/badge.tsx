import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-muted text-muted-foreground border-transparent",
  outline: "border text-muted-foreground",
  up: "bg-up/12 text-up border-up/25",
  late: "bg-late/15 text-[color-mix(in_oklch,var(--late)_70%,var(--foreground))] border-late/30",
  down: "bg-down/12 text-down border-down/25",
  primary: "bg-primary/10 text-primary border-primary/25",
};

export type Tone = keyof typeof tones;

export function Badge({
  className,
  tone = "neutral",
  ...props
}: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
