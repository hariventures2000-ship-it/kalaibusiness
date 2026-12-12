import "server-only";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const MAX_TRACKED_CLIENTS = 5000;

const hits = new Map<string, number[]>();

/**
 * Sliding-window limit held in this server's memory. With several server instances
 * each keeps its own count; move this to a shared store such as Redis at that scale.
 */
export function isRateLimited(client: string, now = Date.now()): boolean {
  const recent = (hits.get(client) ?? []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(client, recent);
    return true;
  }
  recent.push(now);
  hits.delete(client);
  hits.set(client, recent);

  if (hits.size > MAX_TRACKED_CLIENTS) {
    const oldest = hits.keys().next().value;
    if (oldest !== undefined) hits.delete(oldest);
  }
  return false;
}
