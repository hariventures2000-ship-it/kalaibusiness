import "server-only";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { redirect } from "@/i18n/navigation";
import { isSupabaseConfigured } from "./supabase/config";
import { createClient } from "./supabase/server";

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_path: string | null;
  /** Picture from Google sign-in, used when no photo was uploaded. */
  avatar_url: string | null;
  address: string | null;
  preferred_language: "en" | "ta";
  status: "active" | "disabled";
  created_at: string;
}

export interface Account {
  profile: Profile;
  role: "CUSTOMER" | "DRIVER" | "SUPER_ADMIN";
}

/** The signed-in person, checked with the auth server, or null. One lookup per request. */
export const getAccount = cache(async (): Promise<Account | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const [{ data: profile }, { data: role }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", data.user.id).maybeSingle(),
  ]);
  if (!profile || !role) return null;
  return { profile: profile as Profile, role: role.role };
});

/** Use in every protected page and action. Sends everyone else to sign in. */
export async function requireAccount(returnTo = "/dashboard"): Promise<Account> {
  const account = await getAccount();
  const locale = await getLocale();
  if (!account) return redirect({ href: { pathname: "/login", query: { next: returnTo } }, locale });
  if (account.profile.status !== "active") return redirect({ href: { pathname: "/login", query: { error: "ACCOUNT_DISABLED" } }, locale });
  return account;
}

/**
 * True when the person signed in, or opened an emailed link, within the last hour.
 * Setting a password without the current one requires this.
 */
export async function isRecentSession(): Promise<boolean> {
  if (!(await getAccount())) return false;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const methods = (data?.claims.amr ?? []) as (string | { timestamp: number })[];
  const latest = Math.max(0, ...methods.map((item) => (typeof item === "string" ? 0 : item.timestamp)));
  return Date.now() / 1000 - latest < 3600;
}

/** Accepts only paths on this site, so a crafted link cannot send people elsewhere after sign-in. */
export function safePath(value: unknown, fallback = "/dashboard"): string {
  if (typeof value !== "string" || !/^\/(?![/\\])[\w\-/?=&%.#]*$/.test(value)) return fallback;
  return value;
}
