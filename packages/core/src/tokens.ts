const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** A random base62 string. 22 characters carry about 131 bits. */
export function randomString(length = 22): string {
  const out: string[] = [];
  const bytes = new Uint8Array(length * 2);
  while (out.length < length) {
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      // 248 = 62 * 4: rejecting larger bytes keeps the distribution uniform.
      if (b < 248) out.push(ALPHABET[b % 62] as string);
      if (out.length === length) break;
    }
  }
  return out.join("");
}

/** Project ingest key, safe to ship in a bot's environment: it can only send events and pings. */
export const projectKey = () => `flp_${randomString(24)}`;
/** Per-monitor ping token for `/hb/<token>`. */
export const monitorToken = () => `flm_${randomString(20)}`;
/** Personal API token for the REST API. Stored as a SHA-256 hash. */
export const apiToken = () => `fla_${randomString(32)}`;
/** Standard Webhooks signing secret. */
export function webhookSecret(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `whsec_${btoa(String.fromCharCode(...bytes))}`;
}

export function slugify(input: string, max = 40): string {
  return (
    input
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/ı/g, "i")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, max)
      .replace(/-+$/g, "") || "untitled"
  );
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
