import { SquareTerminal } from "lucide-react";
import { type CodeLang, highlight, isTypedShell, langFromTitle } from "@/lib/highlight";
import { cn } from "@/lib/utils";
import { CopyButton } from "./copy-button";

const LABEL: Record<CodeLang, string> = {
  ts: "TypeScript",
  tsx: "TSX",
  sh: "Terminal",
  json: "JSON",
  dotenv: "env",
  xml: "XML",
  http: "HTTP",
  text: "Text",
};

/**
 * A dark code panel with syntax colours and a copy button. Shell snippets read
 * as a terminal: traffic lights, a prompt on each command, and the title.
 */
export async function CodeBlock({
  code,
  title,
  lang,
  className,
}: {
  code: string;
  title?: string;
  lang?: CodeLang;
  className?: string;
}) {
  const language = lang ?? langFromTitle(title);
  const shell = language === "sh";
  const html = await highlight(code, language, shell && isTypedShell(code));
  return (
    <div
      className={cn(
        "bg-code group/code overflow-hidden rounded-xl border border-white/10 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.6)]",
        className,
      )}
    >
      <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.02] py-1 pr-1 pl-3">
        {shell ? (
          <span aria-hidden className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-[#ff5f57]/80" />
            <span className="size-2.5 rounded-full bg-[#febc2e]/80" />
            <span className="size-2.5 rounded-full bg-[#28c840]/80" />
          </span>
        ) : (
          <span aria-hidden className="bg-primary size-1.5 rounded-full" />
        )}
        <span className="ml-1 min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-400">
          {title ?? LABEL[language]}
        </span>
        {title && (
          <span className="hidden items-center gap-1 rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 sm:inline-flex">
            {shell && <SquareTerminal className="size-3" />}
            {LABEL[language]}
          </span>
        )}
        <CopyButton value={code} className="text-zinc-400 hover:bg-white/10 hover:text-zinc-100" />
      </div>
      <div
        className={"code-panel overflow-x-auto p-4 font-mono text-[12.5px] leading-6"}
        // Shiki output from our own strings; no user HTML reaches this.
        // biome-ignore lint/security/noDangerouslySetInnerHtml: highlighted on the server by Shiki
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
