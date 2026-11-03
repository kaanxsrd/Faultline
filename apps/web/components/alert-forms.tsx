"use client";

import { ALERT_KINDS } from "@faultline/core/kinds";
import { Send, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { deleteChannel, testChannel, toggleChannel } from "@/app/[org]/[project]/alerts/actions";
import { cn } from "@/lib/utils";
import { FormMessage, type FormState } from "./form-message";
import { SubmitButton } from "./submit-button";
import { Button } from "./ui/button";
import { Checkbox, Field, Input } from "./ui/input";

export function ChannelForm({
  action,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [type, setType] = useState<"discord" | "webhook">("discord");
  return (
    <form action={formAction} className="grid gap-4">
      <input type="hidden" name="type" value={type} />
      <div className="bg-muted/60 flex w-fit rounded-lg border p-0.5">
        {(["discord", "webhook"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={cn(
              "rounded-md px-3 py-1 text-sm",
              type === t ? "bg-background font-medium shadow-sm" : "text-muted-foreground",
            )}
          >
            {t === "discord" ? "Discord webhook" : "Signed webhook"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
        <Field label="Name" htmlFor="ch-name">
          <Input
            id="ch-name"
            name="name"
            placeholder={type === "discord" ? "#staff-alerts" : "Bot receiver"}
            required
          />
        </Field>
        <Field
          label="URL"
          htmlFor="ch-url"
          hint={
            type === "discord"
              ? "Channel settings → Integrations → Webhooks → Copy Webhook URL."
              : "Receives JSON signed with Standard Webhooks headers. Your bot can turn it into a card with buttons."
          }
        >
          <Input
            id="ch-url"
            name="url"
            required
            placeholder={
              type === "discord"
                ? "https://discord.com/api/webhooks/…"
                : "https://bots.example.com/faultline"
            }
          />
        </Field>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {ALERT_KINDS.map((k) => (
          <Checkbox key={k.kind} name="kinds" value={k.kind} defaultChecked label={k.label} />
        ))}
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton>Add channel</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function ChannelControls({
  org,
  project,
  id,
  enabled,
}: {
  org: string;
  project: string;
  id: string;
  enabled: boolean;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-1">
      <Button
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => start(() => testChannel(org, project, id))}
      >
        <Send /> Test
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() => start(() => toggleChannel(org, project, id, !enabled))}
      >
        {enabled ? "Disable" : "Enable"}
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Delete channel"
        disabled={pending}
        onClick={() => {
          if (confirm("Delete this channel?")) start(() => deleteChannel(org, project, id));
        }}
      >
        <Trash2 />
      </Button>
    </div>
  );
}
