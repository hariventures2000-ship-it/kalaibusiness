-- Kalai Agency platform, part 9: one owner.
-- SUPER_ADMIN is the only administrative role, held by exactly one account. The ADMIN role,
-- its permissions table and the function that created admins are removed. Also: an append-only
-- audit trail, the owner dashboard, quotations, construction projects, product details, and
-- vehicle fitness certificates and archiving.
--
-- What this removes: any ADMIN account becomes an ordinary CUSTOMER account (the person keeps
-- their sign-in, bookings and enquiries), and the admin_profiles permissions table is dropped.
-- No customer, booking, driver, vehicle, payment or enquiry is deleted.

do $$
begin
  if (select count(*) from public.user_roles where role = 'SUPER_ADMIN') > 1 then
    raise exception 'There is more than one SUPER_ADMIN. Set every account except the owner''s to CUSTOMER first, then run this again.';
  end if;
end $$;

-- ================================================================ one administrative role
update public.user_roles set role = 'CUSTOMER', updated_at = now() where role = 'ADMIN';
-- PostgreSQL cannot drop a label from an enum, so the old label is made impossible to use instead.
alter table public.user_roles add constraint user_roles_no_admin_role check (role <> 'ADMIN');
create unique index user_roles_single_owner on public.user_roles (role) where role = 'SUPER_ADMIN';

create or replace function private.current_app_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select r.role from public.user_roles r
  join public.profiles p on p.id = r.user_id and p.status = 'active'
  where r.user_id = (select auth.uid());
$$;
create or replace function private.role_of(p_user uuid) returns public.app_role
language sql stable security definer set search_path = '' as $$
  select r.role from public.user_roles r
  join public.profiles p on p.id = r.user_id and p.status = 'active'
  where r.user_id = p_user;
$$;
-- The security policies keep calling these. Each now means "the owner".
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_super_admin(); $$;
create or replace function private.can_manage(p_business text) returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_super_admin(); $$;
create or replace function private.can_manage_drivers() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_super_admin(); $$;
create or replace function private.can_refund() returns boolean
language sql stable security definer set search_path = '' as $$ select private.is_super_admin(); $$;
create or replace function private.notify_travel_staff(p_type text, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(r.user_id, p_type, p_data)
  from public.user_roles r
  join public.profiles p on p.id = r.user_id and p.status = 'active'
  where r.role = 'SUPER_ADMIN';
end $$;

drop function public.set_admin_account(uuid, public.app_role, boolean, boolean, text[], boolean);
drop table public.admin_profiles;

-- Run once from the Supabase SQL editor, which only the project owner can open. It refuses to
-- run again while an owner exists, and the index above makes a second owner impossible.
create or replace function private.make_first_super_admin(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('make_first_super_admin', 0));
  select r.user_id into v_user from public.user_roles r join auth.users u on u.id = r.user_id
  where r.role = 'SUPER_ADMIN' and lower(u.email) = lower(p_email);
  if found then return 'This account is already the owner.'; end if;
  if exists (select 1 from public.user_roles where role = 'SUPER_ADMIN') then
    raise exception 'An owner already exists. There can be only one.';
  end if;
  select id into v_user from auth.users where lower(email) = lower(p_email) and email_confirmed_at is not null;
  if v_user is null then raise exception 'No confirmed account uses that email. Register and confirm it first.'; end if;
  if exists (select 1 from public.drivers where user_id = v_user) then raise exception 'That account belongs to a driver.'; end if;
  update public.user_roles set role = 'SUPER_ADMIN', updated_at = now() where user_id = v_user;
  return 'Super admin created.';
end $$;

-- ================================================================ audit trail
alter table public.activity_logs
  add column business_slug text,
  -- Only the columns listed in private.audit_safe(), so personal details are never copied here.
  add column old_values jsonb,
  add column new_values jsonb,
  add column request_id text check (length(request_id) <= 100);
create index activity_logs_entity_idx on public.activity_logs (entity, created_at desc);

create function private.audit_safe(p_row jsonb, p_changed text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select nullif(coalesce(jsonb_object_agg(key, value), '{}'), '{}') from jsonb_each(p_row)
  where key = any (p_changed) and key in (
    'role', 'status', 'payment_status', 'is_active', 'is_published', 'kind', 'sort_order', 'name_en', 'title_en', 'category',
    'amount', 'method', 'final_fare', 'estimated_total', 'model', 'rate', 'base_fare', 'minimum_charge', 'included_km_per_day',
    'extra_km_rate', 'driver_allowance_per_day', 'night_charge', 'waiting_rate_per_hour', 'toll_charge', 'parking_charge',
    'per_stop_charge', 'discount_percent', 'price', 'price_unit', 'price_note', 'stock_status', 'quote_amount', 'quote_status',
    'quote_valid_until', 'online_booking', 'seats', 'archived_at', 'insurance_expiry', 'permit_expiry', 'fitness_expiry',
    'tax_percent', 'tax_label', 'payment_policy', 'advance_percent', 'cash_payment_enabled', 'online_payment_enabled',
    'cancellation_cutoff_hours', 'cancellation_fee_percent', 'minimum_notice_hours', 'location_interval_seconds',
    'airport_transfers_enabled', 'disabled_trip_types', 'vehicle_id', 'driver_id', 'default_vehicle_id', 'expires_on');
$$;

create function private.request_id() returns text
language plpgsql stable set search_path = '' as $$
declare v_headers jsonb;
begin
  v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  return left(coalesce(v_headers ->> 'x-request-id', v_headers ->> 'sb-request-id', v_headers ->> 'cf-ray'), 100);
exception when others then return null;
end $$;

create or replace function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changed text[] := '{}';
  v_keys text[];
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(n.key order by n.key), '{}') into v_changed
    from jsonb_each(v_new) n where n.value is distinct from v_old -> n.key and n.key <> 'updated_at';
    if v_changed = '{}' then return null; end if;
    v_keys := v_changed;
  else
    select array_agg(k) into v_keys from jsonb_object_keys(v_row) k;
  end if;
  insert into public.activity_logs (actor_id, action, entity, entity_id, changed, business_slug, old_values, new_values, request_id)
  values ((select auth.uid()), lower(tg_op), tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'user_id', v_row ->> 'vehicle_id', v_row ->> 'driver_id', v_row ->> 'platform'), v_changed,
    case when v_row ? 'business_slug' then v_row ->> 'business_slug'
         when tg_table_name in ('projects', 'project_images') then 'kalai-construction'
         when tg_table_name in ('user_roles', 'profiles', 'company_settings', 'social_links') then null
         else 'kalai-travels' end,
    private.audit_safe(v_old, v_keys), private.audit_safe(v_new, v_keys), private.request_id());
  return null;
end $$;

-- Accounts being disabled or enabled. Other profile edits are personal and are not logged here.
create trigger audit_profiles after update of status on public.profiles
  for each row when (old.status is distinct from new.status) execute function private.audit();

-- Nobody changes history, the server included.
create function private.keep_audit() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'AUDIT_APPEND_ONLY'; end $$;
create trigger activity_logs_append_only before update or delete on public.activity_logs
  for each row execute function private.keep_audit();
create trigger activity_logs_no_truncate before truncate on public.activity_logs
  for each statement execute function private.keep_audit();
revoke update, delete, truncate on public.activity_logs from service_role;

-- Server only: sign-ins and refused access, which no table change records.
create function public.log_security_event(p_action text, p_actor uuid default null, p_detail text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_action not in ('sign_in', 'sign_out', 'sign_in_failed', 'access_denied', 'password_changed', 'password_reset') then
    raise exception 'INVALID_INPUT';
  end if;
  insert into public.activity_logs (actor_id, action, entity, entity_id, reason)
  values (p_actor, p_action, 'security', p_actor::text, left(p_detail, 200));
end $$;

-- ================================================================ vehicles
alter table public.vehicles
  add column fitness_number text check (length(fitness_number) <= 40),
  add column fitness_expiry date,
  add column archived_at timestamptz;
alter table public.vehicles add constraint vehicles_archived_inactive check (archived_at is null or status = 'inactive');

create or replace function private.vehicle_papers_valid(v public.vehicles, p_until date) returns boolean
language sql immutable set search_path = '' as $$
  select (v.insurance_expiry is null or v.insurance_expiry >= p_until)
     and (v.permit_expiry is null or v.permit_expiry >= p_until)
     and (v.fitness_expiry is null or v.fitness_expiry >= p_until);
$$;

create function private.check_archive() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.booking_assignments a join public.bookings b on b.id = a.booking_id
             where a.vehicle_id = new.id and a.is_active and b.status not in ('trip_completed', 'cancelled', 'rejected')) then
    raise exception 'VEHICLE_HAS_BOOKING';
  end if;
  return new;
end $$;
create trigger vehicles_archive before update of archived_at on public.vehicles
  for each row when (old.archived_at is null and new.archived_at is not null) execute function private.check_archive();

-- ================================================================ products and services
alter table public.business_services
  add column category text check (length(category) <= 80),
  add column sizes text check (length(sizes) <= 200),
  add column specifications text check (length(specifications) <= 1500),
  add column price numeric(12, 2) check (price >= 0),
  add column price_unit text check (length(price_unit) <= 40),
  add column stock_status text check (stock_status in ('in_stock', 'limited', 'out_of_stock', 'made_to_order'));

-- ================================================================ construction projects
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title_en text not null check (length(title_en) between 2 and 120),
  title_ta text check (length(title_ta) <= 160),
  description_en text check (length(description_en) <= 2000),
  description_ta text check (length(description_ta) <= 3000),
  category text check (length(category) <= 80),
  location text check (length(location) <= 120),
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'on_hold', 'completed')),
  started_on date,
  completed_on date,
  is_published boolean not null default false, -- off until the owner chooses to show it to customers
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (completed_on is null or started_on is null or completed_on >= started_on)
);
create index projects_order_idx on public.projects (sort_order, created_at desc);
create trigger projects_touch before update on public.projects for each row execute function private.touch_updated_at();
create table public.project_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  path text not null check (length(path) <= 200),
  created_at timestamptz not null default now()
);
create index project_images_project_idx on public.project_images (project_id, created_at);
alter table public.projects enable row level security;
alter table public.project_images enable row level security;
revoke all on public.projects, public.project_images from anon, authenticated;
grant all on public.projects, public.project_images to service_role;
grant select on public.projects, public.project_images to anon, authenticated;
grant insert, update, delete on public.projects, public.project_images to authenticated;
create policy "anyone reads published projects" on public.projects for select to anon, authenticated using (is_published);
create policy "the owner manages projects" on public.projects for all to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create policy "anyone reads pictures of published projects" on public.project_images for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.is_published));
create policy "the owner manages project pictures" on public.project_images for all to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create trigger audit_projects after insert or update or delete on public.projects for each row execute function private.audit();
create trigger audit_project_images after insert or delete on public.project_images for each row execute function private.audit();

-- ================================================================ quotations
-- One quotation per enquiry. Sending a new one replaces it; the audit trail keeps the earlier amount.
alter table public.customer_enquiries
  add column quote_amount numeric(12, 2) check (quote_amount > 0),
  add column quote_details text check (length(quote_details) <= 2000),
  add column quote_valid_until date,
  add column quote_status text check (quote_status in ('sent', 'accepted', 'declined')),
  add column quoted_at timestamptz;

create function public.send_quotation(p_enquiry uuid, p_amount numeric, p_valid_until date, p_details text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.customer_enquiries;
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  select * into e from public.customer_enquiries where id = p_enquiry for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if e.quote_status = 'accepted' then raise exception 'INVALID_STATUS'; end if;
  if p_amount is null or p_amount <= 0 or p_amount >= 10000000000 or p_valid_until is null
     or p_valid_until < (now() at time zone 'Asia/Kolkata')::date or length(trim(coalesce(p_details, ''))) not between 5 and 2000 then
    raise exception 'INVALID_INPUT';
  end if;
  update public.customer_enquiries set quote_amount = round(p_amount, 2), quote_valid_until = p_valid_until,
    quote_details = trim(p_details), quote_status = 'sent', quoted_at = now(),
    status = case when status = 'closed' then status else 'responded' end where id = e.id;
  perform private.notify(e.customer_id, 'quotation_sent', jsonb_build_object('enquiry_id', e.id, 'subject', e.subject, 'business', e.business_slug));
end $$;

create function public.answer_quotation(p_enquiry uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.customer_enquiries;
begin
  select * into e from public.customer_enquiries where id = p_enquiry and customer_id = (select auth.uid()) for update;
  if not found or private.current_app_role() is null then raise exception 'NOT_FOUND'; end if;
  if e.quote_status is distinct from 'sent' or p_accept is null then raise exception 'INVALID_STATUS'; end if;
  if e.quote_valid_until < (now() at time zone 'Asia/Kolkata')::date then raise exception 'QUOTE_EXPIRED'; end if;
  update public.customer_enquiries set quote_status = case when p_accept then 'accepted' else 'declined' end where id = e.id;
  perform private.notify_travel_staff(case when p_accept then 'staff_quotation_accepted' else 'staff_quotation_declined' end,
    jsonb_build_object('enquiry_id', e.id, 'subject', e.subject, 'business', coalesce(e.business_slug, 'general')));
end $$;

-- ================================================================ owner notifications
create function private.notify_owner_of_enquiry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_travel_staff('staff_new_enquiry',
    jsonb_build_object('enquiry_id', new.id, 'subject', new.subject, 'business', coalesce(new.business_slug, 'general')));
  return null;
end $$;
create trigger customer_enquiries_notify after insert on public.customer_enquiries
  for each row execute function private.notify_owner_of_enquiry();

create function private.notify_owner_of_money() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_type text := tg_argv[0];
begin
  if tg_table_name = 'refunds' then v_type := v_type || '_' || new.status; end if;
  perform private.notify_travel_staff(v_type, jsonb_build_object('booking_id', new.booking_id,
    'reference', (select reference from public.bookings where id = new.booking_id), 'amount', new.amount));
  return null;
end $$;
create trigger payments_notify after insert on public.payments
  for each row when (new.method = 'online') execute function private.notify_owner_of_money('staff_payment_received');
create trigger payment_orders_notify after update on public.payment_orders
  for each row when (old.status is distinct from new.status and new.status = 'failed') execute function private.notify_owner_of_money('staff_payment_failed');
create trigger refunds_notify after update on public.refunds
  for each row when (old.status is distinct from new.status and new.status in ('processed', 'failed')) execute function private.notify_owner_of_money('staff_refund');

create function private.notify_owner_of_trip() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_travel_staff('staff_' || new.status, jsonb_build_object('booking_id', new.booking_id,
    'reference', (select reference from public.bookings where id = new.booking_id)));
  return null;
end $$;
create trigger booking_history_notify after insert on public.booking_status_history
  for each row when (new.status in ('driver_arrived', 'trip_started')) execute function private.notify_owner_of_trip();

-- ================================================================ customers
create function public.update_customer_details(p_user uuid, p_name text, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old public.profiles; v_changed text[]; v_phone text := nullif(trim(p_phone), '');
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  if (select role from public.user_roles where user_id = p_user) is distinct from 'CUSTOMER' then raise exception 'NOT_ALLOWED'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 80
     or (v_phone is not null and v_phone !~ '^\+?[0-9 ().-]{7,24}$') then raise exception 'INVALID_INPUT'; end if;
  select * into v_old from public.profiles where id = p_user for update;
  update public.profiles set full_name = trim(p_name), phone = v_phone where id = p_user;
  v_changed := array_remove(array[case when v_old.full_name is distinct from trim(p_name) then 'full_name' end,
    case when v_old.phone is distinct from v_phone then 'phone' end], null);
  if v_changed <> '{}' then
    insert into public.activity_logs (actor_id, action, entity, entity_id, changed, request_id)
    values ((select auth.uid()), 'update', 'profiles', p_user::text, v_changed, private.request_id());
  end if;
end $$;

create function public.owner_customers(p_business text default null, p_search text default null, p_status public.account_status default null,
  p_limit int default 25, p_offset int default 0)
returns table (id uuid, full_name text, email text, phone text, status public.account_status, created_at timestamptz,
  bookings bigint, enquiries bigint, paid numeric, total bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  return query
  select p.id, p.full_name, p.email, p.phone, p.status, p.created_at,
    (select count(*) from public.bookings b where b.customer_id = p.id),
    (select count(*) from public.customer_enquiries e where e.customer_id = p.id),
    (select coalesce(sum(y.amount), 0) from public.payments y join public.bookings b on b.id = y.booking_id where b.customer_id = p.id)
      - (select coalesce(sum(f.amount), 0) from public.refunds f join public.bookings b on b.id = f.booking_id where b.customer_id = p.id and f.status = 'processed'),
    count(*) over ()
  from public.profiles p join public.user_roles r on r.user_id = p.id and r.role = 'CUSTOMER'
  where (p_status is null or p.status = p_status)
    and (nullif(p_search, '') is null or strpos(lower(concat_ws(' ', p.full_name, p.email, p.phone)), lower(p_search)) > 0)
    and (p_business is null
      or (p_business = 'kalai-travels' and exists (select 1 from public.bookings b where b.customer_id = p.id))
      or exists (select 1 from public.customer_enquiries e where e.customer_id = p.id and e.business_slug = p_business))
  order by p.created_at desc, p.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
end $$;

create policy "the owner sees profile photos" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (select private.is_super_admin()));

-- ================================================================ owner dashboard
-- Every figure is added up from recorded rows. Only Kalai Travels takes payments in the
-- platform; the other businesses show enquiries and quotations instead.
--   booking_value: prices of bookings going ahead or done.  captured: money actually received.
--   refunded: money given back.  net: captured minus refunded.
create function public.owner_dashboard(p_business text default null, p_months int default 12) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_travel boolean := coalesce(p_business, 'kalai-travels') = 'kalai-travels';
  v_last timestamp := date_trunc('month', now() at time zone 'Asia/Kolkata');
  v_first timestamp := v_last - make_interval(months => least(greatest(p_months, 1), 24) - 1);
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  if p_business is not null and not exists (select 1 from public.businesses where slug = p_business) then raise exception 'INVALID_INPUT'; end if;
  return jsonb_build_object(
    'customers', (select count(*) from public.user_roles r where r.role = 'CUSTOMER' and (p_business is null
        or (v_travel and exists (select 1 from public.bookings b where b.customer_id = r.user_id))
        or exists (select 1 from public.customer_enquiries e where e.customer_id = r.user_id and e.business_slug = p_business))),
    'enquiries', (select jsonb_build_object('total', count(*), 'new', count(*) filter (where status = 'new'),
        'open', count(*) filter (where status in ('new', 'in_progress')),
        'quotes_waiting', count(*) filter (where quote_status = 'sent'),
        'quotes_accepted', count(*) filter (where quote_status = 'accepted'),
        'accepted_value', coalesce(sum(quote_amount) filter (where quote_status = 'accepted'), 0))
      from public.customer_enquiries where p_business is null or business_slug = p_business),
    'travel', case when v_travel then jsonb_build_object(
      'drivers', (select count(*) from public.drivers),
      'active_drivers', (select count(*) from public.drivers where status = 'active'),
      'drivers_to_verify', (select count(*) from public.drivers where status = 'pending_verification'),
      'active_vehicles', (select count(*) from public.vehicles where status = 'active'),
      'bookings', (select jsonb_build_object('total', count(*),
          'pending', count(*) filter (where status = 'pending'),
          'awaiting_payment', count(*) filter (where status in ('awaiting_payment', 'payment_failed')),
          'confirmed', count(*) filter (where status in ('confirmed', 'vehicle_assigned', 'driver_assigned', 'driver_accepted')),
          'active', count(*) filter (where status in ('driver_en_route', 'driver_arrived', 'trip_started')),
          'completed', count(*) filter (where status = 'trip_completed'),
          'cancelled', count(*) filter (where status in ('cancelled', 'rejected')),
          'cancellation_requested', count(*) filter (where status = 'cancellation_requested'))
        from public.bookings),
      'money', jsonb_build_object(
        'booking_value', (select coalesce(sum(coalesce(final_fare, estimated_total)), 0) from public.bookings where status not in ('cancelled', 'rejected')),
        'captured', (select coalesce(sum(amount), 0) from public.payments),
        'captured_online', (select coalesce(sum(amount), 0) from public.payments where method = 'online'),
        'captured_cash', (select coalesce(sum(amount), 0) from public.payments where method <> 'online'),
        'refunded', (select coalesce(sum(amount), 0) from public.refunds where status = 'processed'),
        'refunds_done', (select count(*) from public.refunds where status = 'processed'),
        'refunds_open', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(amount), 0)) from public.refunds where status in ('requested', 'processing')),
        'refunds_failed', (select count(*) from public.refunds where status = 'failed'),
        'failed', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(amount), 0)) from public.payment_orders where status = 'failed'),
        'pending', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(due), 0)) from
          (select coalesce(b.final_fare, b.estimated_total) - coalesce((select sum(amount) from public.payments p where p.booking_id = b.id), 0) due
           from public.bookings b where b.status not in ('cancelled', 'rejected') and coalesce(b.final_fare, b.estimated_total) is not null) x where due > 0))
    ) end,
    'months', (select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'),
        'captured', case when v_travel then (select coalesce(sum(amount), 0) from public.payments where date_trunc('month', created_at at time zone 'Asia/Kolkata') = m) else 0 end,
        'transactions', case when v_travel then (select count(*) from public.payments where date_trunc('month', created_at at time zone 'Asia/Kolkata') = m) else 0 end,
        'refunded', case when v_travel then (select coalesce(sum(amount), 0) from public.refunds where status = 'processed' and date_trunc('month', updated_at at time zone 'Asia/Kolkata') = m) else 0 end,
        'bookings', case when v_travel then (select count(*) from public.bookings where date_trunc('month', created_at at time zone 'Asia/Kolkata') = m) else 0 end,
        'enquiries', (select count(*) from public.customer_enquiries where (p_business is null or business_slug = p_business) and date_trunc('month', created_at at time zone 'Asia/Kolkata') = m),
        'customers', (select count(*) from public.profiles p join public.user_roles r on r.user_id = p.id and r.role = 'CUSTOMER'
          where date_trunc('month', p.created_at at time zone 'Asia/Kolkata') = m)) order by m)
      from generate_series(v_first, v_last, interval '1 month') m),
    'businesses', (select jsonb_agg(jsonb_build_object('slug', s.slug,
        'bookings', case when s.slug = 'kalai-travels' then (select count(*) from public.bookings) else 0 end,
        'net', case when s.slug = 'kalai-travels' then (select coalesce(sum(amount), 0) from public.payments)
          - (select coalesce(sum(amount), 0) from public.refunds where status = 'processed') else 0 end,
        'enquiries', (select count(*) from public.customer_enquiries e where e.business_slug = s.slug),
        'open_enquiries', (select count(*) from public.customer_enquiries e where e.business_slug = s.slug and e.status in ('new', 'in_progress')),
        'accepted_value', (select coalesce(sum(quote_amount), 0) from public.customer_enquiries e where e.business_slug = s.slug and e.quote_status = 'accepted'),
        'offerings', (select count(*) from public.business_services o where o.business_slug = s.slug and o.is_active)) order by s.sort_order)
      from public.businesses s));
end $$;

-- Lets the apps say "run the latest migration" instead of failing on a missing column.
create function public.platform_version() returns int language sql immutable set search_path = '' as $$ select 9 $$;

-- ================================================================ permissions for all of the above
revoke execute on function public.log_security_event(text, uuid, text), public.send_quotation(uuid, numeric, date, text),
  public.answer_quotation(uuid, boolean), public.update_customer_details(uuid, text, text),
  public.owner_customers(text, text, public.account_status, int, int), public.owner_dashboard(text, int),
  public.platform_version() from public, anon, authenticated;
revoke execute on function private.audit_safe(jsonb, text[]), private.request_id(), private.keep_audit(), private.check_archive(),
  private.notify_owner_of_enquiry(), private.notify_owner_of_money(), private.notify_owner_of_trip() from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.send_quotation(uuid, numeric, date, text), public.answer_quotation(uuid, boolean),
  public.update_customer_details(uuid, text, text), public.owner_customers(text, text, public.account_status, int, int),
  public.owner_dashboard(text, int), public.platform_version() to authenticated;
-- Server only (service role): log_security_event.
