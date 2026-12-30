import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { recordSecurityEvent } from "./security-log";
import { isSupabaseConfigured } from "./supabase/config";
import { createClient } from "./supabase/server";

export const businessNames = {
  "kalai-travels": "Kalai Travels",
  "kalai-eco-plates": "Kalai Eco Plates",
  "kalai-construction": "Kalai Construction",
} as const;
export type BusinessSlug = keyof typeof businessNames;
export const businessSlugs = Object.keys(businessNames) as BusinessSlug[];

export interface Owner {
  id: string;
  name: string;
  email: string;
  phone: string | null;
}

/**
 * An owner, or null for everyone else. There is one administrative role, SUPER_ADMIN, and the
 * database allows at most two accounts to hold it (the business owner and the developer). Read from the database on every request, and enforced
 * again by the database on every query, so nothing here depends on what a browser sends.
 */
export const getOwner = cache(async (): Promise<Owner | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const id = data.user.id;
  const [{ data: profile }, { data: role }] = await Promise.all([
    supabase.from("profiles").select("full_name, email, phone, status").eq("id", id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", id).maybeSingle(),
  ]);
  if (!profile || profile.status !== "active" || role?.role !== "SUPER_ADMIN") {
    await recordSecurityEvent("access_denied", { actor: id, limit: 3 });
    return null;
  }
  return { id, name: profile.full_name || profile.email || "", email: profile.email ?? "", phone: profile.phone };
});

/** For pages. Anyone but the owner is sent to sign in. */
export async function requireOwner(): Promise<Owner> {
  return (await getOwner()) ?? redirect(`/login?next=${encodeURIComponent(safePath((await headers()).get("x-path")))}`);
}

/** For actions. Null means the caller may not do this. */
export const checkOwner = getOwner;

export const BUSINESS_COOKIE = "kalai-business";

/** The business chosen in the header. Only narrows what is shown; it never grants anything. */
export const getBusiness = cache(async (): Promise<BusinessSlug | undefined> => {
  const value = (await cookies()).get(BUSINESS_COOKIE)?.value;
  return businessSlugs.find((slug) => slug === value);
});

/** Accepts only paths on this site, so a crafted link cannot send people elsewhere after sign-in. */
export function safePath(value: unknown, fallback = "/"): string {
  return typeof value === "string" && /^\/(?![/\\])[\w\-/?=&%.]*$/.test(value) ? value : fallback;
}
