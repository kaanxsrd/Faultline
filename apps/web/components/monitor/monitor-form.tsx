"use client";

import { useActionState, useState } from "react";
import { FormMessage, type FormState } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Checkbox, Field, Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface MonitorDefaults {
  name: string;
  slug: string;
  scheduleKind: "interval" | "cron";
  intervalSeconds: number | null;
  cron: string | null;
  timezone: string;
  graceSeconds: number;
  maxRuntimeSeconds: number | null;
  isPublic: boolean;
}

function splitInterval(seconds: number | null): [number, string] {
  const s = seconds ?? 3600;
  if (s % 86_400 === 0) return [s / 86_400, "days"];
  if (s % 3600 === 0) return [s / 3600, "hours"];
  return [Math.round(s / 60), "minutes"];
}

const ZONES = [
  "UTC",
  "Europe/Istanbul",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Tokyo",
];

export function MonitorForm({
  action,
  defaults,
  isNew,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  defaults?: Partial<MonitorDefaults>;
  isNew: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [kind, setKind] = useState<"interval" | "cron">(defaults?.scheduleKind ?? "interval");
  const [every, unit] = splitInterval(defaults?.intervalSeconds ?? null);
  return (
    <form action={formAction} className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="name">
          <Input
            id="name"
            name="name"
            defaultValue={defaults?.name}
            placeholder="Weekly model training"
            required
            maxLength={80}
          />
        </Field>
        {isNew && (
          <Field
            label="Slug"
            htmlFor="slug"
            hint="Used in ping URLs and the SDK. Leave empty to derive it from the name."
          >
            <Input id="slug" name="slug" placeholder="model-training" pattern="[a-z0-9-]{1,40}" />
          </Field>
        )}
      </div>

      <div className="grid gap-2">
        <span className="text-sm font-medium">Schedule</span>
        <input type="hidden" name="scheduleKind" value={kind} />
        <div className="bg-muted/60 flex w-fit rounded-lg border p-0.5">
          {(["interval", "cron"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cn(
                "rounded-md px-3 py-1 text-sm",
                kind === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground",
              )}
            >
              {k === "interval" ? "Every…" : "Cron expression"}
            </button>
          ))}
        </div>
        {kind === "interval" ? (
          <div className="flex gap-2">
            <Input
              name="every"
              type="number"
              min={1}
              defaultValue={every}
              className="w-28"
              aria-label="Every"
            />
            <Select name="unit" defaultValue={unit} className="w-32" aria-label="Unit">
              <option value="minutes">minutes</option>
              <option value="hours">hours</option>
              <option value="days">days</option>
            </Select>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-[1fr_14rem]">
            <Input
              name="cron"
              defaultValue={defaults?.cron ?? "0 3 * * 1"}
              className="font-mono"
              aria-label="Cron expression"
            />
            <Select
              name="timezone"
              defaultValue={defaults?.timezone ?? "UTC"}
              aria-label="Time zone"
            >
              {[...new Set([defaults?.timezone ?? "UTC", ...ZONES])].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </Select>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Grace period (minutes)"
          htmlFor="graceMinutes"
          hint="How late a ping may be before the monitor goes down."
        >
          <Input
            id="graceMinutes"
            name="graceMinutes"
            type="number"
            min={0}
            step="any"
            defaultValue={(defaults?.graceSeconds ?? 300) / 60}
          />
        </Field>
        <Field
          label="Max run time (minutes)"
          htmlFor="maxRuntimeMinutes"
          hint="Optional. A start ping with no finish after this is a timeout."
        >
          <Input
            id="maxRuntimeMinutes"
            name="maxRuntimeMinutes"
            type="number"
            min={1}
            step="any"
            defaultValue={defaults?.maxRuntimeSeconds ? defaults.maxRuntimeSeconds / 60 : ""}
          />
        </Field>
      </div>

      <Checkbox
        name="isPublic"
        defaultChecked={defaults?.isPublic}
        label="Show on the status page"
        hint="Visitors see its name, state and 90-day uptime, never its URL."
      />

      <div className="flex items-center gap-3">
        <SubmitButton>{isNew ? "Create monitor" : "Save changes"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
