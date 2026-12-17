-- Google sign-in: keep the name and picture Google provides.
-- Run after 20261213000300_security.sql. Safe to run on a database that has the earlier files only.

-- The picture Google gives at sign-in. Only Google's own image addresses are kept, and people
-- cannot edit this column themselves (it is left out of the update grant in the security file).
alter table public.profiles
  add column if not exists avatar_url text
  check (avatar_url is null or (length(avatar_url) <= 500 and avatar_url ~ '^https://[a-z0-9-]+\.googleusercontent\.com/'));

/** Google's picture from sign-in details, or null if it is missing or not from Google. */
create or replace function private.google_picture(p_meta jsonb) returns text
language sql immutable set search_path = '' as $$
  select v from (select coalesce(nullif(p_meta ->> 'avatar_url', ''), nullif(p_meta ->> 'picture', '')) v) s
  where length(v) <= 500 and v ~ '^https://[a-z0-9-]+\.googleusercontent\.com/'
$$;

-- Same as before, plus the picture. Roles still always start as CUSTOMER, whatever the sign-up sends.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_phone text := nullif(trim(v_meta ->> 'phone'), '');
begin
  insert into public.profiles (id, full_name, email, phone, preferred_language, avatar_url)
  values (
    new.id,
    left(coalesce(nullif(trim(v_meta ->> 'full_name'), ''), nullif(trim(v_meta ->> 'name'), ''), ''), 80),
    new.email,
    case when v_phone ~ '^\+?[0-9 ().-]{7,24}$' then v_phone end,
    case when v_meta ->> 'preferred_language' = 'ta' then 'ta' else 'en' end,
    private.google_picture(v_meta)
  ) on conflict (id) do nothing;
  insert into public.user_roles (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;

-- When someone who registered with email later uses Google, Supabase adds Google's details to the
-- account. Fill in a missing name and refresh the picture; never overwrite a name they chose.
create or replace function private.handle_user_details_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  update public.profiles set
    full_name = case when full_name = ''
      then left(coalesce(nullif(trim(v_meta ->> 'full_name'), ''), nullif(trim(v_meta ->> 'name'), ''), ''), 80)
      else full_name end,
    avatar_url = coalesce(private.google_picture(v_meta), avatar_url)
  where id = new.id;
  return new;
end $$;

drop trigger if exists on_auth_user_details_changed on auth.users;
create trigger on_auth_user_details_changed after update of raw_user_meta_data on auth.users
  for each row when (old.raw_user_meta_data is distinct from new.raw_user_meta_data)
  execute function private.handle_user_details_change();

revoke all on function private.google_picture(jsonb), private.handle_user_details_change() from public, anon, authenticated;
