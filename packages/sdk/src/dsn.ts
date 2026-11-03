/**
 * A DSN carries the project key and the server in one string:
 * `https://flp_3kQ9xZ…@faultline.vante.app`. The key is a public, ingest-only
 * credential: it can send events and heartbeats and nothing else.
 */
export interface Dsn {
  key: string;
  /** Origin plus any path prefix, without a trailing slash. */
  base: string;
}

export function parseDsn(dsn: string): Dsn {
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    throw new Error(`faultline: invalid DSN "${dsn}"`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("faultline: the DSN must start with https://");
  }
  const key = decodeURIComponent(url.username);
  if (!key.startsWith("flp_")) throw new Error("faultline: the DSN has no project key (flp_…)");
  const path = url.pathname.replace(/\/$/, "");
  return { key, base: `${url.protocol}//${url.host}${path}` };
}

export const ingestUrl = (dsn: Dsn) => `${dsn.base}/api/v1/ingest`;

export type HeartbeatKind = "success" | "start" | "fail";

export function heartbeatUrl(dsn: Dsn, monitor: string, kind: HeartbeatKind = "success"): string {
  const base = `${dsn.base}/hb/${encodeURIComponent(dsn.key)}/${encodeURIComponent(monitor)}`;
  return kind === "success" ? base : `${base}/${kind}`;
}
