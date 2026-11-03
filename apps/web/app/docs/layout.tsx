import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DocsNav, DocsPager } from "@/components/docs/docs-nav";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = { title: { default: "Docs", template: "%s · Faultline docs" } };

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-10 px-5 py-10">
        <aside className="hidden w-52 shrink-0 md:block">
          <div className="sticky top-24">
            <DocsNav />
          </div>
        </aside>
        <article className="max-w-3xl min-w-0 flex-1 pb-10">
          {children}
          <DocsPager />
        </article>
      </div>
      <SiteFooter />
    </div>
  );
}
