import { cn } from "@/lib/utils";

export type FormState = { error?: string; ok?: string } | undefined;

export function FormMessage({ state, className }: { state: FormState; className?: string }) {
  if (!state?.error && !state?.ok) return null;
  return (
    <p
      role={state.error ? "alert" : "status"}
      className={cn("text-sm", state.error ? "text-destructive" : "text-up", className)}
    >
      {state.error ?? state.ok}
    </p>
  );
}
