"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { authClient, authErrorMessage, safeNext } from "@/lib/auth-client";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(form: FormData) {
    setPending(true);
    setError(null);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const res =
      mode === "sign-in"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: String(form.get("name") ?? "") });
    if (res.error) {
      setError(authErrorMessage(res.error));
      setPending(false);
      return;
    }
    router.push(next);
    router.refresh();
  }

  const other = mode === "sign-in" ? "/sign-up" : "/sign-in";
  const query = params.get("next") ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <form action={onSubmit} className="grid gap-4">
      <div className="mb-1">
        <h1 className="text-lg font-semibold tracking-tight">
          {mode === "sign-in" ? "Welcome back" : "Create your account"}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {mode === "sign-in" ? "Sign in to see what broke." : "Start catching errors in a minute."}
        </p>
      </div>
      {mode === "sign-up" && (
        <Field label="Name" htmlFor="name">
          <Input id="name" name="name" required autoComplete="name" maxLength={80} />
        </Field>
      )}
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" required autoComplete="email" />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        hint={mode === "sign-up" ? "At least 10 characters." : undefined}
      >
        <Input
          id="password"
          name="password"
          type="password"
          required
          minLength={mode === "sign-up" ? 10 : undefined}
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
        />
      </Field>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="mt-1 w-full">
        {pending && <Loader2 className="animate-spin" />}
        {mode === "sign-in" ? "Sign in" : "Create account"}
      </Button>
      <p className="text-muted-foreground text-center text-sm">
        {mode === "sign-in" ? "New here? " : "Already have an account? "}
        <Link href={`${other}${query}`} className="text-primary font-medium hover:underline">
          {mode === "sign-in" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}
