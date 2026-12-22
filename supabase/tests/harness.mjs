// Runs the real migrations on an in-process Postgres, with the parts of Supabase they rely on.
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const migrations = fileURLToPath(new URL("../migrations/", import.meta.url));

export const supabaseShim = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema storage; create schema extensions;
  grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique,
    raw_user_meta_data jsonb, email_confirmed_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated, service_role;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  -- Supabase grants these by default; the migrations must take them back.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

export async function createDatabase() {
  const db = new PGlite({ extensions: { btree_gist } });
  await db.exec(supabaseShim);
  for (const file of readdirSync(migrations).sort()) await db.exec(readFileSync(migrations + file, "utf8"));

  /** Runs SQL the way the API would for this person: same database role, same identity. */
  const as = (user) => async (sql, params = []) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ""]);
      await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
      return (await tx.query(sql, params)).rows;
    });
  const admin = async (sql, params = []) => (await db.query(sql, params)).rows;
  const addUser = async (email, meta = {}) =>
    (await admin("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [email, meta]))[0].id;
  return { db, as, admin, addUser };
}

/** Takes a driver through real verification: licence details, an approved licence paper, then approval. */
export async function approveDriver(h, staff, driverId, staffUserId) {
  await staff(
    "insert into driver_profiles (driver_id,licence_number,licence_expiry) values ($1,'TN-0000000000',current_date+3650) on conflict (driver_id) do update set licence_number=excluded.licence_number, licence_expiry=excluded.licence_expiry",
    [driverId],
  );
  const [doc] = await staff("insert into driver_documents (driver_id,kind,file_path,uploaded_by) values ($1,'licence',$2,$3) returning id", [driverId, `${driverId}/licence-check.pdf`, staffUserId]);
  await staff("select review_driver_document($1,'approved')", [doc.id]);
  await staff("select set_driver_status($1,'active')", [driverId]);
}
