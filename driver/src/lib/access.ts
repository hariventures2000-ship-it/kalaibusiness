import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isSupabaseConfigured } from "./supabase/config";
import { createClient } from "./supabase/server";

export type DriverStatus = "pending_verification" | "active" | "inactive" | "suspended" | "rejected";

/** The driver's own record, as the database function driver_self() returns it. */
export interface DriverSelf {
  id: string; full_name: string; phone: string; email: string | null; status: DriverStatus; status_reason: string | null;
  employee_code: string | null; experience_years: number | null; verified_at: string | null; created_at: string;
  licence_number: string | null; licence_expiry: string | null; address: string | null; photo_path: string | null;
  date_of_birth: string | null; emergency_contact_name: string | null; emergency_contact_phone: string | null;
  vehicle: { name: string; registration_number: string | null; model: string | null; seats: number; has_ac: boolean; status: string } | null;
}

export interface Account {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "DRIVER" | "SUPER_ADMIN";
  isActive: boolean;
  /** Set only for a signed-in driver account. */
  driver: DriverSelf | null;
  /** Only verified, active drivers can take trip actions. The database enforces the same rule. */
  canOperate: boolean;
}

/**
 * The signed-in person, read from the database on every request. The role and driver status
 * come from the database, never from the browser. The database checks them again on every call.
 */
export const getAccount = cache(async (): Promise<Account | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const id = data.user.id;
  const [{ data: profile }, { data: roleRow }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, phone, status").eq("id", id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", id).maybeSingle(),
  ]);
  if (!profile || !roleRow) return null;
  const role = roleRow.role as Account["role"];
  const isActive = profile.status === "active";
  let driver: DriverSelf | null = null;
  if (isActive && role === "DRIVER") {
    const { data: self } = await supabase.rpc("driver_self");
    driver = (self as DriverSelf | null) ?? null;
  }
  return {
    id, role, isActive, driver,
    name: driver?.full_name || profile.full_name || profile.email || "",
    email: profile.email ?? "",
    phone: profile.phone,
    canOperate: driver?.status === "active",
  };
});

/** For pages. Signs people in first; anyone who is not a driver sees "No access". */
export async function requireDriver(): Promise<Account & { driver: DriverSelf }> {
  const account = await getAccount();
  if (!account) redirect(`/login?next=${encodeURIComponent(safePath((await headers()).get("x-path")))}`);
  if (!account.isActive || account.role !== "DRIVER" || !account.driver) redirect("/no-access");
  return account as Account & { driver: DriverSelf };
}

/** For actions. Null means the caller is not a driver who may act. */
export async function checkDriver(operate = true): Promise<Account | null> {
  const account = await getAccount();
  if (!account?.driver) return null;
  return !operate || account.canOperate ? account : null;
}

/** Accepts only paths on this site, so a crafted link cannot send people elsewhere after sign-in. */
export function safePath(value: unknown, fallback = "/"): string {
  return typeof value === "string" && /^\/(?![/\\])[\w\-/?=&%.]*$/.test(value) ? value : fallback;
}
