import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { isSupabaseConfigured } from "./supabase/config";
import { createClient } from "./supabase/server";

export const businessNames = {
  "kalai-travels": "Kalai Travels",
  "kalai-eco-plates": "Kalai Eco Plates",
  "kalai-construction": "Kalai Construction",
} as const;
export type BusinessSlug = keyof typeof businessNames;
export const businessSlugs = Object.keys(businessNames) as BusinessSlug[];

export type Permission = "staff" | "super" | "drivers" | "driver" | BusinessSlug;

export interface Account {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "DRIVER" | "ADMIN" | "SUPER_ADMIN";
  isActive: boolean;
  businesses: BusinessSlug[];
  can: (permission: Permission) => boolean;
}

/**
 * The signed-in person and what they may do, read from the database on every request.
 * This decides which pages and buttons exist. The database enforces the same rules again
 * on every query, so a mistake here cannot expose or change anything.
 */
export const getAccount = cache(async (): Promise<Account | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const id = data.user.id;
  const [{ data: profile }, { data: roleRow }, { data: access }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, phone, status").eq("id", id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", id).maybeSingle(),
    supabase.from("admin_profiles").select("is_active, can_manage_drivers, business_slugs").eq("user_id", id).maybeSingle(),
  ]);
  if (!profile || !roleRow) return null;

  const role = roleRow.role as Account["role"];
  const isSuper = role === "SUPER_ADMIN";
  const isActive = profile.status === "active" && (role !== "ADMIN" || access?.is_active === true);
  const businesses = isSuper ? businessSlugs : role === "ADMIN" ? ((access?.business_slugs ?? []) as BusinessSlug[]) : [];
  return {
    id, role, isActive, businesses,
    name: profile.full_name || profile.email || "",
    email: profile.email ?? "",
    phone: profile.phone,
    can(permission) {
      if (!isActive) return false;
      if (permission === "staff") return isSuper || role === "ADMIN";
      if (permission === "super") return isSuper;
      if (permission === "driver") return role === "DRIVER";
      if (permission === "drivers") return isSuper || (role === "ADMIN" && access?.can_manage_drivers === true && businesses.includes("kalai-travels"));
      return businesses.includes(permission);
    },
  };
});

/** For pages. Signs people in first, and shows "not found" for areas they may not open. */
export async function requireAccess(permission: Permission): Promise<Account> {
  const account = await getAccount();
  if (!account) redirect(`/login?next=${encodeURIComponent(safePath((await headers()).get("x-path")))}`);
  if (!account.isActive || account.role === "CUSTOMER") redirect("/no-access");
  if (!account.can(permission)) notFound();
  return account;
}

/** For actions. Null means the caller may not do this. */
export async function checkAccess(permission: Permission): Promise<Account | null> {
  const account = await getAccount();
  return account?.can(permission) ? account : null;
}

/** Accepts only paths on this site, so a crafted link cannot send people elsewhere after sign-in. */
export function safePath(value: unknown, fallback = "/"): string {
  return typeof value === "string" && /^\/(?![/\\])[\w\-/?=&%.]*$/.test(value) ? value : fallback;
}
