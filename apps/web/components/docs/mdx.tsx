import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import { type ComponentProps, isValidElement, type ReactNode } from "react";
import { CodeBlock } from "@/components/code-block";
import type { CodeLang } from "@/lib/highlight";
import { cn } from "@/lib/utils";

function heading(Tag: "h2" | "h3", className: string) {
  return function Heading({ id, children }: { id?: string; children?: ReactNode }) {
    return (
      <Tag id={id} className={cn("group scroll-mt-20 font-semibold tracking-tight", className)}>
        {children}
        {id && (
          <a
            href={`#${id}`}
            className="text-muted-foreground ml-2 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            aria-label="Link to this section"
          >
            #
          </a>
        )}
      </Tag>
    );
  };
}

function Anchor({ href = "", children, ...rest }: ComponentProps<"a">) {
  const className = "text-primary underline-offset-4 hover:underline";
  if (href.startsWith("/") && !href.startsWith("/api/") && !href.startsWith("/hb/")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  if (href.startsWith("#")) {
    return (
      <a href={href} className={className} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} className={className} target="_blank" rel="noreferrer" {...rest}>
      {children}
    </a>
  );
}

const MDX_LANGS: Record<string, CodeLang> = {
  ts: "ts",
  typescript: "ts",
  tsx: "tsx",
  js: "ts",
  sh: "sh",
  bash: "sh",
  shell: "sh",
  json: "json",
  xml: "xml",
  http: "http",
  env: "dotenv",
};

/** Fenced code in the docs: the same highlighted panel as the rest of the site. */
function DocsPre({ children }: { children?: ReactNode }) {
  const code = isValidElement<{ className?: string; children?: ReactNode }>(children)
    ? children
    : null;
  const raw =
    typeof code?.props.children === "string"
      ? code.props.children
      : String(code?.props.children ?? "");
  const lang = MDX_LANGS[code?.props.className?.replace("language-", "") ?? ""] ?? "text";
  return <CodeBlock code={raw.replace(/\n$/, "")} lang={lang} className="my-6" />;
}

export function Callout({
  kind = "note",
  children,
}: {
  kind?: "note" | "warning";
  children: ReactNode;
}) {
  return (
    <div
      role="note"
      className={cn(
        "relative my-6 overflow-hidden rounded-xl border py-3 pr-4 pl-5 text-sm [&>p]:my-0",
        "before:absolute before:inset-y-0 before:left-0 before:w-1",
        kind === "warning"
          ? "border-late/40 bg-late/5 before:bg-late"
          : "border-primary/25 bg-primary/5 before:bg-primary",
      )}
    >
      {children}
    </div>
  );
}

export const docsComponents: MDXComponents = {
  h1: ({ children }) => (
    <h1 className="text-gradient text-4xl font-semibold tracking-tighter text-balance sm:text-[2.6rem]">
      {children}
    </h1>
  ),
  h2: heading("h2", "mt-14 mb-4 border-b pb-3 text-2xl"),
  h3: heading("h3", "mt-8 mb-3 text-lg"),
  p: ({ children }) => <p className="my-4 leading-7">{children}</p>,
  a: Anchor,
  ul: ({ children }) => <ul className="my-4 list-disc space-y-2 pl-6">{children}</ul>,
  ol: ({ children }) => <ol className="my-4 list-decimal space-y-2 pl-6">{children}</ol>,
  li: ({ children }) => <li className="leading-7 [&>p]:my-1">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="text-muted-foreground my-6 border-l-2 pl-4">{children}</blockquote>
  ),
  hr: () => <hr className="my-10" />,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  pre: DocsPre,
  code: ({ children }) => (
    <code className="bg-muted text-foreground rounded-md border px-1.5 py-0.5 font-mono text-[0.85em]">
      {children}
    </code>
  ),
  table: ({ children }) => (
    <div className="bg-card my-6 w-full overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-muted/40 text-left">{children}</thead>,
  th: ({ children }) => (
    <th className="px-4 py-2.5 text-xs font-medium tracking-wide whitespace-nowrap uppercase">
      {children}
    </th>
  ),
  td: ({ children }) => <td className="border-t px-4 py-2.5 align-top">{children}</td>,
  Callout,
};
