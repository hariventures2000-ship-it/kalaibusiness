import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createServiceClient } from "./supabase/server";

const memory = new Map<string, number[]>();

function takeFromMemory(key: string, max: number, windowSeconds: number): boolean {
  const now = Date.now();
  const recent = (memory.get(key) ?? []).filter((time) => now - time < windowSeconds * 1000);
  if (recent.length >= max) return false;
  memory.delete(key);
  memory.set(key, [...recent, now]);
  if (memory.size > 5000) memory.delete(memory.keys().next().value!);
  return true;
}

/** The right-most forwarded address is the one added by the closest proxy; earlier ones can be forged. */
async function visitorAddress(): Promise<string> {
  return (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}

/** Addresses and emails are stored only as keyed hashes. */
const hash = (value: string) =>
  createHash("sha256").update(`${process.env.SUPABASE_SERVICE_ROLE_KEY ?? "local"}:${value}`).digest("hex").slice(0, 32);

/**
 * Counts one attempt by this visitor and says whether it is allowed. Shared through the
 * database when the service key is set, otherwise kept in this server's memory.
 * Pass a subject, such as an email address, to count by that instead of by visitor.
 */
export async function takeRateLimit(action: string, max: number, windowSeconds: number, subject?: string): Promise<boolean> {
  const key = `${action}:${hash(subject ?? (await visitorAddress()))}`;
  const service = createServiceClient();
  if (service) {
    const { data, error } = await service.rpc("take_rate_limit", { p_key: key, p_max: max, p_window_seconds: windowSeconds });
    if (!error) return data === true;
    console.error("[rate-limit] Falling back to memory:", error.message);
  }
  return takeFromMemory(key, max, windowSeconds);
}
