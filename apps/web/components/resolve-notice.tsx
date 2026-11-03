"use client";

import { useTransition } from "react";
import { resolveNotice } from "@/app/[org]/[project]/status-page/actions";
import { Button } from "./ui/button";

export function ResolveNotice({ org, project, id }: { org: string; project: string; id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() => start(() => resolveNotice(org, project, id))}
    >
      Mark resolved
    </Button>
  );
}
