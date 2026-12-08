type Bucket = { count: number; windowStart: number };

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 60_000;
const MAX_AUTHENTICATED = 40;
const MAX_GUEST = 15;

export function checkAiRateLimit(key: string, authenticated: boolean): { ok: boolean; retryAfterSec?: number } {
  const limit = authenticated ? MAX_AUTHENTICATED : MAX_GUEST;
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || now - bucket.windowStart > WINDOW_MS) {
    buckets.set(key, { count: 1, windowStart: now });
    return { ok: true };
  }

  if (bucket.count >= limit) {
    const retryAfterSec = Math.ceil((WINDOW_MS - (now - bucket.windowStart)) / 1000);
    return { ok: false, retryAfterSec };
  }

  bucket.count += 1;
  return { ok: true };
}