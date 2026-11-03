"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useTransition } from "react";
import {
  createInvite,
  createToken,
  removeMember,
  revokeToken,
  type SecretState,
} from "@/app/[org]/settings/actions";
import { CopyField } from "./copy-button";
import { FormMessage } from "./form-message";
import { SubmitButton } from "./submit-button";
import { Button } from "./ui/button";
import { Checkbox, Input, Select } from "./ui/input";

function Secret({ state }: { state: SecretState }) {
  return (
    <div className="grid gap-2">
      <FormMessage state={state} />
      {state?.secret && <CopyField value={state.secret} />}
    </div>
  );
}

export function InviteForm({ org }: { org: string }) {
  const [state, action] = useActionState(createInvite.bind(null, org), undefined);
  return (
    <form action={action} className="grid gap-3">
      <div className="flex gap-2">
        <Select name="role" defaultValue="member" className="w-36" aria-label="Role">
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </Select>
        <SubmitButton variant="outline">Create invite link</SubmitButton>
      </div>
      <Secret state={state} />
    </form>
  );
}

export function TokenForm({ org }: { org: string }) {
  const [state, action] = useActionState(createToken.bind(null, org), undefined);
  return (
    <form action={action} className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input name="name" placeholder="mainframe bot" className="w-56" aria-label="Token name" />
        <Checkbox name="canWrite" label="Can resolve and mute" />
        <SubmitButton variant="outline">Create token</SubmitButton>
      </div>
      <Secret state={state} />
    </form>
  );
}

export function RevokeToken({ org, id }: { org: string; id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() => start(() => revokeToken(org, id))}
    >
      Revoke
    </Button>
  );
}

export function RemoveMember({ org, userId }: { org: string; userId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label="Remove member"
      disabled={pending}
      onClick={() => {
        if (confirm("Remove this member?")) start(() => removeMember(org, userId));
      }}
    >
      <Trash2 />
    </Button>
  );
}
