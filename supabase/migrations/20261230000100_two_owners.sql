-- Kalai Agency platform, part 12: two owner accounts.
-- The business owner and the developer who built and looks after the platform both hold
-- SUPER_ADMIN, which stays the only administrative role. Both have exactly the same access.
--
-- Rules the database enforces:
--   * At most two accounts hold SUPER_ADMIN.
--   * SUPER_ADMIN can be granted only by private.add_owner(), run in the Supabase SQL Editor
--     (which needs the Supabase login). No page, API or browser request can grant it, and no
--     public sign-up can become an owner.
--   * The last owner cannot be removed, so the portal can never be left without one.
-- Every grant and removal is written to the audit trail (activity_logs) by the existing trigger.
--
-- What this changes: the one-owner index is replaced by the rules above. No account, booking,
-- order, payment or other data is changed by running this file.

-- ================================================================ at most two owners
drop index if exists public.user_roles_single_owner;

create or replace function private.guard_owner_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role = 'SUPER_ADMIN' and (tg_op = 'INSERT' or old.role is distinct from 'SUPER_ADMIN') then
    if coalesce(current_setting('kalai.grant_owner', true), '') <> 'on' then
      raise exception 'The owner role can be granted only with private.add_owner() in the SQL Editor.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('kalai_owner_role', 0));
    if (select count(*) from public.user_roles where role = 'SUPER_ADMIN' and user_id <> new.user_id) >= 2 then
      raise exception 'There are already two owner accounts. Remove one with private.remove_owner() first.';
    end if;
  end if;
  if tg_op = 'UPDATE' and old.role = 'SUPER_ADMIN' and new.role is distinct from 'SUPER_ADMIN' then
    perform pg_advisory_xact_lock(hashtextextended('kalai_owner_role', 0));
    if not exists (select 1 from public.user_roles where role = 'SUPER_ADMIN' and user_id <> old.user_id) then
      raise exception 'This is the last owner account, so it cannot be removed.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists user_roles_guard_owner on public.user_roles;
create trigger user_roles_guard_owner before insert or update of role on public.user_roles
  for each row execute function private.guard_owner_role();

-- ================================================================ granting and removing (SQL Editor only)
-- The person must have a confirmed account first: signing in once with Google (on the website or
-- the owner portal) creates one, as does registering and confirming the email.
create or replace function private.add_owner(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  select id into v_user from auth.users
  where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null;
  if v_user is null then
    raise exception 'No confirmed account uses that email. Sign in once with Google on the website or the owner portal (or register and confirm the email), then run this again.';
  end if;
  if exists (select 1 from public.user_roles where user_id = v_user and role = 'SUPER_ADMIN') then
    return 'This account is already an owner.';
  end if;
  if exists (select 1 from public.drivers where user_id = v_user) then
    raise exception 'That account belongs to a driver. Use a different email for the owner.';
  end if;
  perform set_config('kalai.grant_owner', 'on', true);
  insert into public.user_roles (user_id, role) values (v_user, 'SUPER_ADMIN')
  on conflict (user_id) do update set role = 'SUPER_ADMIN', updated_at = now();
  perform set_config('kalai.grant_owner', 'off', true);
  update public.profiles set status = 'active' where id = v_user and status <> 'active';
  return 'Owner access granted. They can now sign in to the owner portal.';
end $$;

create or replace function private.remove_owner(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  select r.user_id into v_user from public.user_roles r join auth.users u on u.id = r.user_id
  where r.role = 'SUPER_ADMIN' and lower(u.email) = lower(trim(p_email));
  if v_user is null then return 'That email is not an owner account.'; end if;
  update public.user_roles set role = 'CUSTOMER', updated_at = now() where user_id = v_user;
  return 'Owner access removed. The account is now an ordinary customer account.';
end $$;

-- Kept so the setup guide's first command still works; it now follows the same rules.
create or replace function private.make_first_super_admin(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  return private.add_owner(p_email);
end $$;

-- Owners listed by email, for checking in the SQL Editor: select * from private.owner_accounts();
create or replace function private.owner_accounts() returns table (email text, full_name text, status public.account_status, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.email::text, p.full_name, p.status, r.updated_at
  from public.user_roles r join auth.users u on u.id = r.user_id join public.profiles p on p.id = r.user_id
  where r.role = 'SUPER_ADMIN' order by r.updated_at;
$$;

revoke execute on function private.guard_owner_role(), private.add_owner(text), private.remove_owner(text),
  private.make_first_super_admin(text), private.owner_accounts() from public, anon, authenticated;

create or replace function public.platform_version() returns int language sql immutable set search_path = '' as $$ select 12 $$;
