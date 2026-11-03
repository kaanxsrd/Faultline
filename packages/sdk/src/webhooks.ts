/**
 * Verifies signed alert webhooks from Faultline (Standard Webhooks:
 * https://www.standardwebhooks.com). Works in Bun, Node.js 18+ and edge runtimes.
 *
 *   const ok = await verifyWebhook(secret, {
 *     id: req.headers.get("webhook-id"),
 *     timestamp: req.headers.get("webhook-timestamp"),
 *     signature: req.headers.get("webhook-signature"),
 *   }, rawBody);
 */

export interface WebhookHeaders {
  id: string | null | undefined;
  timestamp: string | null | undefined;
  signature: string | null | undefined;
}

function toBase64(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

/** Constant-time string comparison. */
function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sign(
  secret: string,
  id: string,
  timestamp: number | string,
  body: string,
): Promise<string> {
  const raw = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const key = await crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${id}.${timestamp}.${body}`),
  );
  return `v1,${toBase64(mac)}`;
}

/**
 * True when the signature matches and the timestamp is within `toleranceSeconds`
 * of now (five minutes by default), which stops replays of captured requests.
 */
export async function verifyWebhook(
  secret: string,
  headers: WebhookHeaders,
  body: string,
  toleranceSeconds = 300,
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) return false;
  const expected = await sign(secret, id, timestamp, body);
  return signature.split(" ").some((s) => equal(s, expected));
}
