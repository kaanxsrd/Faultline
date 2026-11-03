/** Alert kinds, in their own module so client components can import them cheaply. */
export type AlertKind = "issue.new" | "issue.regressed" | "monitor.down" | "monitor.up" | "test";

export const ALERT_KINDS: { kind: Exclude<AlertKind, "test">; label: string }[] = [
  { kind: "issue.new", label: "New issue" },
  { kind: "issue.regressed", label: "Resolved issue came back" },
  { kind: "monitor.down", label: "Monitor down" },
  { kind: "monitor.up", label: "Monitor recovered" },
];
