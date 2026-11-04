import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DocsNav, DocsPager, MobileDocsNav } from "@/components/docs/docs-nav";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = { title: { default: "Docs", template: "%s · Faultline docs" } };

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <div className="page-container flex flex-1 flex-col gap-6 py-6 md:flex-row md:gap-10 md:py-10">
        <MobileDocsNav />
        <aside className="-ml-3 hidden w-52 shrink-0 md:block">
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
