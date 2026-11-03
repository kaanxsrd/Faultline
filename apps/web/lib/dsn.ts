import "server-only";
import { appUrl } from "./env";

export function dsnFor(key: string) {
  const u = new URL(appUrl());
  return `${u.protocol}//${key}@${u.host}${u.pathname.replace(/\/$/, "")}`;
}
