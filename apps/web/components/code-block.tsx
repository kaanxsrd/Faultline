import { CopyButton } from "./copy-button";

/** A dark code panel with a copy button; reads as a terminal in both themes. */
export function CodeBlock({ code, title }: { code: string; title?: string }) {
  return (
    <div className="bg-code overflow-hidden rounded-lg border border-white/10">
      <div className="flex items-center justify-between border-b border-white/10 py-1 pr-1 pl-4">
        <span className="font-mono text-[11px] text-zinc-400">{title ?? "shell"}</span>
        <CopyButton value={code} className="text-zinc-400 hover:bg-white/10 hover:text-zinc-100" />
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-6 text-zinc-200">
        {code}
      </pre>
    </div>
  );
}
