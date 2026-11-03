/**
 * Fixed-window counters in process memory. Enough for one web instance; with
 * several, each enforces its own share, which errs on the generous side.
 */
const windows = new Map<string, { start: number; count: number }>();

export function rateLimit(key: string, max: number, windowMs = 60_000, cost = 1) {
  const now = Date.now();
  let w = windows.get(key);
  if (!w || now - w.start >= windowMs) {
    w = { start: now, count: 0 };
    windows.set(key, w);
    if (windows.size > 50_000) {
      for (const [k, v] of windows) if (now - v.start >= windowMs) windows.delete(k);
    }
  }
  w.count += cost;
  const retryAfter = Math.ceil((w.start + windowMs - now) / 1000);
  return { ok: w.count <= max, retryAfter, remaining: Math.max(0, max - w.count) };
}
