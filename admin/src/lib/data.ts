import "server-only";
import { createClient } from "./supabase/server";

export const PAGE_SIZE = 25;

/** Shown as the error page, never as an empty list that looks like missing records. */
export function need<T extends { data: unknown; error: { message: string } | null }>(result: T): NonNullable<T["data"]> {
  if (result.error) throw new Error(`Database: ${result.error.message}`);
  return result.data as NonNullable<T["data"]>;
}

/** Keeps letters, numbers, and a few safe marks, so a search can never change the query around it. */
export const cleanSearch = (value: unknown) =>
  typeof value === "string" ? value.replace(/[^\p{L}\p{M}\p{N} @.+-]/gu, "").trim().slice(0, 60) : "";

export function pageOf(value: unknown): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1;
}

export const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined => allowed.find((item) => item === value);
export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

export interface VehicleOption { id: string; name: string; seats: number; status: string }

export async function getVehicleOptions(): Promise<VehicleOption[]> {
  const supabase = await createClient();
  return need(await supabase.from("vehicles").select("id, name, seats, status").is("archived_at", null).order("name")) as VehicleOption[];
}
