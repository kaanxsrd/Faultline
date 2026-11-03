"use client";

import { Pause, Play, Trash2 } from "lucide-react";
import { useTransition } from "react";
import { deleteMonitor, setPaused } from "@/app/[org]/[project]/monitors/actions";
import { Button } from "@/components/ui/button";

export function MonitorControls({
  org,
  project,
  slug,
  paused,
}: {
  org: string;
  project: string;
  slug: string;
  paused: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => start(() => setPaused(org, project, slug, !paused))}
      >
        {paused ? <Play /> : <Pause />} {paused ? "Resume" : "Pause"}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Delete monitor"
        disabled={pending}
        onClick={() => {
          if (confirm(`Delete ${slug} and its ping history?`))
            start(() => deleteMonitor(org, project, slug));
        }}
      >
        <Trash2 />
      </Button>
    </div>
  );
}
