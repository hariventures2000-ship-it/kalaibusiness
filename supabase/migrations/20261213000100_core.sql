-- Kalai Agency platform, part 1: people, roles, businesses, enquiries, settings.
-- One database serves the public site, the admin site, and future mobile apps.

create extension if not exists btree_gist with schema extensions;

-- Helpers live in a schema the API does not expose.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create type public.app_role as enum ('CUSTOMER', 'DRIVER', 'ADMIN', 'SUPER_ADMIN');
create type public.account_status as enum ('active', 'disabled');
create type public.enquiry_status as enum ('new', 'in_progress', 'responded', 'closed');
create type public.enquiry_kind as enum ('enquiry', 'quotation');
create type public.service_kind as enum ('service', 'product');

-- ---------------------------------------------------------------- businesses
create table public.businesses (
  slug text primary key check (slug ~ '^[a-z0-9-]{3,40}$'),
  name text not null,
  is_active boolean not null default true,
  sort_order int not null default 0
);

insert into public.businesses (slug, name, sort_order) values
  ('kalai-travels', 'Kalai Travels', 1),
  ('kalai-eco-plates', 'Kalai Eco Plates', 2),
  ('kalai-construction', 'Kalai Construction', 3);

-- ---------------------------------------------------------------- people
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 80),
  email text,
  phone text check (phone is null or phone ~ '^\+?[0-9 ().-]{7,24}$'),
  avatar_path text check (avatar_path is null or length(avatar_path) <= 200),
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ta')),
  status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Roles are kept apart from profiles so that nothing a user can edit grants access.
create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'CUSTOMER',
  updated_at timestamptz not null default now()
);

create table public.admin_profiles (
  user_id uuid primary key references public.user_roles (user_id) on delete cascade,
  is_active boolean not null default true,
  can_manage_drivers boolean not null default false,
  business_slugs text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- role checks
-- The role of the signed-in user, or null when signed out or disabled.
create function private.current_app_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select r.role
  from public.user_roles r
  join public.profiles p on p.id = r.user_id and p.status = 'active'
  left join public.admin_profiles a on a.user_id = r.user_id
  where r.user_id = (select auth.uid())
    and (r.role <> 'ADMIN' or coalesce(a.is_active, false));
$$;

create function private.is_super_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_app_role() = 'SUPER_ADMIN', false);
$$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_app_role() in ('ADMIN', 'SUPER_ADMIN'), false);
$$;

create function private.can_manage(p_business text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_super_admin() or exists (
    select 1 from public.admin_profiles a
    where a.user_id = (select auth.uid()) and p_business = any (a.business_slugs)
      and private.current_app_role() = 'ADMIN'
  );
$$;

create function private.can_manage_drivers() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_super_admin() or exists (
    select 1 from public.admin_profiles a
    where a.user_id = (select auth.uid()) and a.can_manage_drivers
      and private.can_manage('kalai-travels')
  );
$$;

-- ---------------------------------------------------------------- account creation
-- Every new account is a CUSTOMER, whatever the sign-up request claims.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_phone text := nullif(trim(v_meta ->> 'phone'), '');
begin
  insert into public.profiles (id, full_name, email, phone, preferred_language)
  values (
    new.id,
    left(coalesce(nullif(trim(v_meta ->> 'full_name'), ''), nullif(trim(v_meta ->> 'name'), ''), ''), 80),
    new.email,
    case when v_phone ~ '^\+?[0-9 ().-]{7,24}$' then v_phone end,
    case when v_meta ->> 'preferred_language' = 'ta' then 'ta' else 'en' end
  ) on conflict (id) do nothing;
  insert into public.user_roles (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.handle_user_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email, updated_at = now() where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- services and products
create table public.business_services (
  id uuid primary key default gen_random_uuid(),
  business_slug text not null references public.businesses (slug),
  kind public.service_kind not null default 'service',
  name_en text not null check (length(name_en) between 2 and 120),
  name_ta text check (length(name_ta) <= 160),
  description_en text check (length(description_en) <= 1000),
  description_ta text check (length(description_ta) <= 1500),
  price_note text check (length(price_note) <= 120),
  image_path text check (length(image_path) <= 200),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_services_business_idx on public.business_services (business_slug, sort_order);
create trigger business_services_touch before update on public.business_services
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- enquiries
create table public.customer_enquiries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.profiles (id) on delete set null,
  business_slug text references public.businesses (slug), -- null: general enquiry
  kind public.enquiry_kind not null default 'enquiry',
  name text not null check (length(name) between 2 and 80),
  email text not null check (length(email) between 5 and 254),
  phone text not null check (length(phone) between 7 and 24),
  subject text not null check (length(subject) between 3 and 120),
  message text not null check (length(message) between 10 and 3000),
  status public.enquiry_status not null default 'new',
  response text check (length(response) <= 4000),
  responded_at timestamptz,
  submission_id text unique check (length(submission_id) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_enquiries_customer_idx on public.customer_enquiries (customer_id, created_at desc);
create index customer_enquiries_queue_idx on public.customer_enquiries (status, created_at desc);
create index customer_enquiries_business_idx on public.customer_enquiries (business_slug, created_at desc);
create trigger customer_enquiries_touch before update on public.customer_enquiries
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- reviews
create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  business_slug text not null references public.businesses (slug),
  customer_name text not null check (length(customer_name) between 2 and 80),
  review text not null check (length(review) between 5 and 1000),
  rating smallint not null check (rating between 1 and 5),
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);
create index testimonials_published_idx on public.testimonials (created_at desc) where is_published;

-- ---------------------------------------------------------------- notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (length(type) <= 60), -- the apps translate this
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create function private.notify(p_user uuid, p_type text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, data)
  select p_user, p_type, p_data where p_user is not null;
$$;

create function private.enquiry_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.response is distinct from old.response and new.response is not null then
    new.responded_at := now();
    if new.status in ('new', 'in_progress') then new.status := 'responded'; end if;
    perform private.notify(new.customer_id, 'enquiry_responded',
      jsonb_build_object('enquiry_id', new.id, 'subject', new.subject, 'business', new.business_slug));
  end if;
  return new;
end $$;
create trigger customer_enquiries_response before update on public.customer_enquiries
  for each row execute function private.enquiry_changed();

-- ---------------------------------------------------------------- settings
-- Exactly one row. Everything in it is shown publicly, so never store secrets here.
create table public.company_settings (
  id boolean primary key default true check (id),
  phone text check (length(phone) <= 24),
  whatsapp text check (length(whatsapp) <= 24),
  email text check (length(email) <= 254),
  address_en text check (length(address_en) <= 300),
  address_ta text check (length(address_ta) <= 400),
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  business_hours_en text check (length(business_hours_en) <= 120),
  business_hours_ta text check (length(business_hours_ta) <= 160),
  cash_payment_enabled boolean not null default false,
  cancellation_cutoff_hours int not null default 24 check (cancellation_cutoff_hours between 0 and 720),
  minimum_notice_hours int not null default 2 check (minimum_notice_hours between 0 and 720),
  updated_at timestamptz not null default now()
);
insert into public.company_settings (id) values (true);
create trigger company_settings_touch before update on public.company_settings
  for each row execute function private.touch_updated_at();

create table public.social_links (
  platform text primary key check (platform in ('facebook', 'instagram', 'linkedin', 'youtube')),
  url text not null check (url ~ '^https://' and length(url) <= 300)
);

-- ---------------------------------------------------------------- audit trail
create table public.activity_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  changed text[] not null default '{}', -- column names only, never values
  created_at timestamptz not null default now()
);
create index activity_logs_time_idx on public.activity_logs (created_at desc);

create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_changed text[] := '{}';
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}') into v_changed
    from jsonb_each(to_jsonb(new)) n
    where n.value is distinct from to_jsonb(old) -> n.key and n.key <> 'updated_at';
    if v_changed = '{}' then return null; end if;
  end if;
  insert into public.activity_logs (actor_id, action, entity, entity_id, changed)
  values ((select auth.uid()), lower(tg_op), tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'user_id', v_row ->> 'vehicle_id', v_row ->> 'driver_id', v_row ->> 'platform'), v_changed);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['user_roles', 'admin_profiles', 'business_services', 'customer_enquiries',
                           'testimonials', 'company_settings', 'social_links'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function private.audit()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- rate limiting (server only)
create table private.rate_limits (
  key text not null,
  hit_at timestamptz not null default clock_timestamp()
);
create index rate_limits_key_idx on private.rate_limits (key, hit_at);

-- Returns true when the caller is within the limit, and counts the attempt.
create function public.take_rate_limit(p_key text, p_max int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));
  delete from private.rate_limits where hit_at < now() - interval '1 day';
  select count(*) into v_count from private.rate_limits
  where key = p_key and hit_at > clock_timestamp() - make_interval(secs => p_window_seconds);
  if v_count >= p_max then return false; end if;
  insert into private.rate_limits (key) values (p_key);
  return true;
end $$;
