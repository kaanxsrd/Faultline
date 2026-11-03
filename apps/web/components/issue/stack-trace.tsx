import type { ExceptionInfo, Frame } from "@vantedev/faultline-sdk";
import { cn } from "@/lib/utils";

/** Innermost frame first, like a terminal; library frames fold into one row. */
function groups(frames: Frame[]) {
  const reversed = [...frames].reverse();
  const out: { inApp: boolean; frames: Frame[] }[] = [];
  for (const f of reversed) {
    const last = out.at(-1);
    if (last && last.inApp === f.inApp && !f.inApp) last.frames.push(f);
    else out.push({ inApp: f.inApp, frames: [f] });
  }
  return out;
}

function FrameRow({ frame, first }: { frame: Frame; first: boolean }) {
  return (
    <div
      className={cn(
        "flex items-baseline gap-3 px-4 py-1.5 font-mono text-[12.5px]",
        first && frame.inApp && "bg-primary/[0.07]",
      )}
    >
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          frame.inApp ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <span className={frame.inApp ? "font-medium" : ""}>{frame.file ?? "?"}</span>
        {frame.function && <span className="text-muted-foreground"> in </span>}
        {frame.function && (
          <span className={frame.inApp ? "text-primary" : ""}>{frame.function}</span>
        )}
      </span>
      {frame.line !== undefined && (
        <span className="text-muted-foreground shrink-0 text-[11px]">
          line {frame.line}
          {frame.column !== undefined ? `:${frame.column}` : ""}
        </span>
      )}
    </div>
  );
}

export function StackTrace({
  exception,
  label,
}: {
  exception: Omit<ExceptionInfo, "causes">;
  label?: string;
}) {
  const g = groups(exception.frames);
  let firstInApp = true;
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="bg-muted/40 border-b px-4 py-3">
        {label && (
          <div className="text-muted-foreground mb-1 text-[11px] font-medium tracking-wide uppercase">
            {label}
          </div>
        )}
        <div className="font-mono text-sm">
          <span className="text-primary font-semibold">{exception.type}</span>
          <span className="text-muted-foreground">: </span>
          <span className="break-words">{exception.value}</span>
        </div>
      </div>
      {exception.frames.length ? (
        <div className="divide-border/60 divide-y">
          {g.map((grp, i) => {
            if (grp.inApp) {
              return grp.frames.map((f, j) => {
                const isFirst = firstInApp;
                firstInApp = false;
                // biome-ignore lint/suspicious/noArrayIndexKey: frames have no identity.
                return <FrameRow key={`${i}-${j}`} frame={f} first={isFirst} />;
              });
            }
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: frames have no identity.
              <details key={i} className="group">
                <summary className="text-muted-foreground hover:bg-accent/40 cursor-pointer list-none px-4 py-1.5 font-mono text-[11.5px]">
                  <span className="group-open:hidden">▸</span>
                  <span className="hidden group-open:inline">▾</span> {grp.frames.length} library
                  frame
                  {grp.frames.length > 1 ? "s" : ""}
                </summary>
                {grp.frames.map((f, j) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: frames have no identity.
                  <FrameRow key={j} frame={f} first={false} />
                ))}
              </details>
            );
          })}
        </div>
      ) : exception.stack ? (
        <pre className="text-muted-foreground overflow-x-auto p-4 font-mono text-xs">
          {exception.stack}
        </pre>
      ) : (
        <p className="text-muted-foreground px-4 py-3 text-sm">
          No stack trace was sent with this event.
        </p>
      )}
    </div>
  );
}
