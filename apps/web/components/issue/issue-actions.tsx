"use client";

import { BellOff, Check, ChevronDown, RotateCcw } from "lucide-react";
import { useTransition } from "react";
import { updateIssueStatus } from "@/app/[org]/[project]/actions";
import { Button } from "@/components/ui/button";

const MUTES = [
  { label: "for 1 hour", seconds: 3600 },
  { label: "for 1 day", seconds: 86_400 },
  { label: "for 7 days", seconds: 604_800 },
  { label: "until unmuted", seconds: 0 },
];

export function IssueActions({
  org,
  project,
  issueId,
  status,
}: {
  org: string;
  project: string;
  issueId: string;
  status: "unresolved" | "resolved" | "muted";
}) {
  const [pending, start] = useTransition();
  const set = (s: "unresolved" | "resolved" | "muted", seconds?: number) =>
    start(() => updateIssueStatus(org, project, issueId, s, seconds));

  if (status !== "unresolved") {
    return (
      <Button variant="outline" disabled={pending} onClick={() => set("unresolved")}>
        <RotateCcw /> {status === "resolved" ? "Unresolve" : "Unmute"}
      </Button>
    );
  }
  return (
    <div className="flex gap-2">
      <Button disabled={pending} onClick={() => set("resolved")}>
        <Check /> Resolve
      </Button>
      <details className="relative">
        <summary className="hover:bg-accent bg-background inline-flex h-9 cursor-pointer list-none items-center gap-2 rounded-md border px-4 text-sm font-medium">
          <BellOff className="size-4" /> Mute <ChevronDown className="size-3.5" />
        </summary>
        <div className="bg-card absolute right-0 z-20 mt-1 w-44 rounded-md border p-1 shadow-lg">
          {MUTES.map((m) => (
            <button
              key={m.label}
              type="button"
              disabled={pending}
              onClick={() => set("muted", m.seconds || undefined)}
              className="hover:bg-accent block w-full rounded px-2 py-1.5 text-left text-sm"
            >
              Mute {m.label}
            </button>
          ))}
        </div>
      </details>
    </div>
  );
}
