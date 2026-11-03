"use client";

import { type ReactNode, useActionState } from "react";
import { FormMessage, type FormState } from "./form-message";
import { SubmitButton } from "./submit-button";

/** A server-action form with a submit button and an inline result message. */
export function ActionForm({
  action,
  submit,
  children,
  className,
  variant,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  children: ReactNode;
  className?: string;
  variant?: "default" | "outline" | "destructive";
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className ?? "grid gap-4"}>
      {children}
      <div className="flex items-center gap-3">
        <SubmitButton variant={variant}>{submit}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
