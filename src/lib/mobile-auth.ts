import "server-only";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import type { Account, Profile } from "@/lib/auth";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/config";

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

/**
 * The person signed in to a Kalai mobile app, from the Supabase access token in the Authorization header.
 * The token is checked with the auth server, and the returned client acts as that person,
 * so row level security applies exactly as on the website. Returns null for anyone else.
 */
export async function getMobileAccount(request: Request) {
  if (!isSupabaseConfigured) return null;
  const token = BEARER.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const supabase = createPlainClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  const [{ data: profile }, { data: role }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", data.user.id).maybeSingle(),
  ]);
  if (!profile || !role) return null;
  const account: Account = { profile: profile as Profile, role: role.role };
  return { account, supabase };
}
