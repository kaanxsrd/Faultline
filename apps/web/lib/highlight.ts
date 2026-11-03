import "server-only";
import { createHighlighter, type Highlighter } from "shiki";
import { codeTheme } from "./code-theme";

export type CodeLang = "ts" | "tsx" | "sh" | "json" | "dotenv" | "xml" | "http" | "text";

const LANGS: Exclude<CodeLang, "text">[] = ["ts", "tsx", "sh", "json", "dotenv", "xml", "http"];

let highlighter: Promise<Highlighter> | undefined;

/**
 * Whether a shell snippet is commands to type (gets `$` prompts) rather than a
 * crontab or a file: any line starting with a cron schedule means a crontab.
 */
export function isTypedShell(code: string): boolean {
  return !code.split("\n").some((l) => /^\s*([0-9*@]|[A-Z_]+=\S+\s*$)/.test(l));
}

/** Lines that start a command: not blank, not a comment, not a continuation. */
function commandLines(code: string): Set<number> {
  const out = new Set<number>();
  const lines = code.split("\n");
  lines.forEach((line, i) => {
    const prev = lines[i - 1];
    if (!line.trim() || line.trimStart().startsWith("#")) return;
    if (prev?.trimEnd().endsWith("\\")) return;
    out.add(i + 1);
  });
  return out;
}

/** Code as highlighted HTML (spans with inline colours inside a bare <pre>). */
export async function highlight(code: string, lang: CodeLang, prompt = false): Promise<string> {
  const prompts = prompt ? commandLines(code) : new Set<number>();
  highlighter ??= createHighlighter({ themes: [codeTheme], langs: LANGS });
  const h = await highlighter;
  return h.codeToHtml(code, {
    lang,
    theme: codeTheme.name,
    // The panel draws its own background and padding.
    transformers: [
      {
        pre(node) {
          delete node.properties.style;
          node.properties.tabindex = undefined;
        },
        line(node, line) {
          if (!prompts.has(line)) return;
          node.children.unshift({
            type: "element",
            tagName: "span",
            properties: { class: "prompt", "aria-hidden": "true" },
            children: [{ type: "text", value: "$ " }],
          });
        },
      },
    ],
  });
}

/** Guesses the language from a panel title such as "index.ts", ".env" or "curl". */
export function langFromTitle(title: string | undefined): CodeLang {
  const t = (title ?? "").toLowerCase();
  if (t.endsWith(".tsx")) return "tsx";
  if (t.endsWith(".ts") || t.endsWith(".js") || t.includes("sdk")) return "ts";
  if (t.endsWith(".json")) return "json";
  if (t.startsWith(".env")) return "dotenv";
  return "sh";
}
