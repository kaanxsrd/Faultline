"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input } from "@/components/ui/input";
import { createOrganization } from "./actions";

export function OnboardingForm({ defaultOrg }: { defaultOrg: string }) {
  const [state, action] = useActionState(createOrganization, undefined);
  return (
    <form action={action} className="grid gap-4">
      <Field
        label="Organization"
        htmlFor="orgName"
        hint="Your team, server or company. You can invite people later."
      >
        <Input id="orgName" name="orgName" defaultValue={defaultOrg} required maxLength={60} />
      </Field>
      <Field
        label="First project"
        htmlFor="projectName"
        hint="Usually one per codebase, e.g. your bots monorepo."
      >
        <Input
          id="projectName"
          name="projectName"
          placeholder="Discord bots"
          required
          maxLength={60}
        />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full">Create and get the DSN</SubmitButton>
    </form>
  );
}
