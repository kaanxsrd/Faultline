/** Builds the ping URL for a monitor given as a URL or as a slug plus a DSN. */
export function pingUrl(
  monitor: string,
  dsn: string | undefined,
  kind?: "start" | "fail" | number,
): string {
  let base: string;
  if (/^https?:\/\//.test(monitor)) {
    base = monitor.replace(/\/(start|fail|\d+)\/?$/, "").replace(/\/$/, "");
  } else {
    if (!dsn) throw new Error(`"${monitor}" is a slug: set FAULTLINE_DSN or pass --dsn`);
    const u = new URL(dsn);
    const key = decodeURIComponent(u.username);
    if (!key.startsWith("flp_")) throw new Error("the DSN has no project key (flp_…)");
    base = `${u.protocol}//${u.host}${u.pathname.replace(/\/$/, "")}/hb/${key}/${encodeURIComponent(monitor)}`;
  }
  if (kind === undefined || kind === 0) return base;
  return `${base}/${kind}`;
}

/** Keeps the last `max` bytes of a stream, for the fail ping's body. */
export function tail(max: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  return {
    push(chunk: Buffer) {
      chunks.push(chunk);
      size += chunk.length;
      while (size > max && chunks.length > 1) size -= (chunks.shift() as Buffer).length;
    },
    text() {
      const all = Buffer.concat(chunks);
      return all.subarray(Math.max(0, all.length - max)).toString("utf8");
    },
  };
}
