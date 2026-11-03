"use client";

import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

type AuthError =
  | { code?: string | undefined; message?: string | undefined; status?: number }
  | null
  | undefined;

export function authErrorMessage(error: AuthError): string {
  if (!error) return "Something went wrong. Please try again.";
  if (error.status === 429) return "Too many attempts. Wait a minute and try again.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match an account.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Try signing in.";
    case "PASSWORD_TOO_SHORT":
      return "Use at least 10 characters.";
    case "EMAIL_PASSWORD_SIGN_UP_DISABLED":
      return "Sign-ups are closed on this instance. Ask an admin for an invite.";
    default:
      return error.message ?? "Something went wrong. Please try again.";
  }
}

/** Only same-origin relative paths are followed after sign-in. */
export function safeNext(next: string | null | undefined, fallback = "/dashboard"): string {
  return next?.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")
    ? next
    : fallback;
}
