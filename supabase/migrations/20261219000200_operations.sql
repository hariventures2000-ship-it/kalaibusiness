-- Kalai Agency platform, part 8: the driver portal, driver verification, vehicle papers,
-- fuller pricing, payment policy, staff notifications, internal notes, super admin overrides,
-- and organisation reports. Adds to what exists. Nothing here deletes data.

-- ================================================================ settings
alter table public.company_settings
  -- Trip types customers may not choose. Airport transfers also need airport_transfers_enabled.
  add column disabled_trip_types public.trip_type[] not null default '{}',
  -- 'full': pay everything online. 'advance': pay advance_percent first, the rest later.
  -- 'after_confirmation': staff confirm first, then the customer pays.
  add column payment_policy text not null default 'full' check (payment_policy in ('full', 'advance', 'after_confirmation')),
  add column advance_percent numeric(5, 2) not null default 25 check (advance_percent between 1 and 100),
  -- How often a driver's phone reports its position during a trip.
  add column location_interval_seconds int not null default 10 check (location_interval_seconds between 5 and 120);

-- ================================================================ audit trail
-- Why a person with authority did something unusual. Written only by database functions.
alter table public.activity_logs add column reason text check (length(reason) <= 500);

-- ================================================================ admin permissions
alter table public.admin_profiles add column can_refund boolean not null default false;

create function private.can_refund() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_super_admin() or exists (
    select 1 from public.admin_profiles a
    where a.user_id = (select auth.uid()) and a.can_refund and private.can_manage('kalai-travels'));
$$;

-- ================================================================ drivers
create type public.driver_status as enum ('pending_verification', 'active', 'inactive', 'suspended', 'rejected');

alter table public.drivers
  add column status public.driver_status not null default 'pending_verification',
  add column status_reason text check (length(status_reason) <= 300),
  add column employee_code text unique check (length(employee_code) between 1 and 30),
  add column experience_years smallint check (experience_years between 0 and 60),
  add column verified_at timestamptz,
  add column verified_by uuid references public.profiles (id) on delete set null;
-- Drivers created before verification existed keep working as they did.
update public.drivers set status = (case when is_active then 'active' else 'inactive' end)::public.driver_status;

-- is_active now follows status, so every existing check ("only active drivers") keeps working.
create function private.sync_driver_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.is_active := new.status = 'active';
  return new;
end $$;
create trigger drivers_status before insert or update on public.drivers
  for each row execute function private.sync_driver_status();

-- Status changes go through set_driver_status(), which checks the papers first.
revoke insert (is_active), update (is_active) on public.drivers from authenticated;
grant insert (employee_code, experience_years), update (employee_code, experience_years) on public.drivers to authenticated;

alter table public.driver_profiles
  add column date_of_birth date check (date_of_birth > '1940-01-01'),
  add column emergency_contact_name text check (length(emergency_contact_name) <= 80),
  add column emergency_contact_phone text check (emergency_contact_phone ~ '^\+?[0-9 ().-]{7,24}$');

-- The signed-in driver's record, whatever its status. For reading their own details only:
-- trip actions keep using current_driver(), which requires an active driver.
create function private.own_driver() returns uuid
language sql stable security definer set search_path = '' as $$
  select d.id from public.drivers d
  where d.user_id = (select auth.uid()) and private.current_app_role() = 'DRIVER';
$$;

create policy "drivers read their identity details" on public.driver_profiles for select to authenticated
  using (driver_id = (select private.own_driver()));

-- ---------------------------------------------------------------- driver documents
create table public.driver_documents (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers (id) on delete cascade,
  kind text not null check (kind in ('licence', 'identity', 'address_proof', 'badge', 'other')),
  file_path text not null unique check (length(file_path) <= 200),
  expires_on date,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text check (length(review_note) <= 300),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index driver_documents_driver_idx on public.driver_documents (driver_id, created_at desc);
alter table public.driver_documents enable row level security;
grant select, delete on public.driver_documents to authenticated;
grant insert (driver_id, kind, file_path, expires_on, uploaded_by) on public.driver_documents to authenticated;
grant all on public.driver_documents to service_role;
create policy "driver managers read documents" on public.driver_documents for select to authenticated
  using ((select private.can_manage_drivers()) or driver_id = (select private.own_driver()));
create policy "driver managers add documents" on public.driver_documents for insert to authenticated
  with check ((select private.can_manage_drivers()) and uploaded_by = (select auth.uid()));
create policy "driver managers remove documents" on public.driver_documents for delete to authenticated
  using ((select private.can_manage_drivers()));
create trigger audit_driver_documents after insert or update or delete on public.driver_documents
  for each row execute function private.audit();

-- Files uploaded before this table existed are listed for review.
insert into public.driver_documents (driver_id, kind, file_path)
select p.driver_id, 'other', path from public.driver_profiles p, unnest(p.document_paths) path
on conflict (file_path) do nothing;

-- Drivers may open their own files; only driver managers add or remove them.
create policy "drivers read their documents" on storage.objects for select to authenticated
  using (bucket_id = 'driver-documents' and (storage.foldername(name))[1] = (select private.own_driver())::text);

-- ---------------------------------------------------------------- trips a driver turned down
create table public.assignment_declines (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  driver_id uuid not null references public.drivers (id) on delete cascade,
  reason text check (length(reason) <= 300),
  created_at timestamptz not null default now()
);
create index assignment_declines_driver_idx on public.assignment_declines (driver_id, created_at desc);
create index assignment_declines_booking_idx on public.assignment_declines (booking_id);
alter table public.assignment_declines enable row level security;
grant select on public.assignment_declines to authenticated;
grant all on public.assignment_declines to service_role;
create policy "travel staff and the driver read declines" on public.assignment_declines for select to authenticated
  using ((select private.can_manage('kalai-travels')) or driver_id = (select private.own_driver()));

-- ================================================================ vehicles
alter table public.vehicles
  add column model text check (length(model) <= 80),
  -- Off: staff can still assign the vehicle, but customers cannot pick it.
  add column online_booking boolean not null default true,
  add column insurance_number text check (length(insurance_number) <= 40),
  add column insurance_expiry date,
  add column permit_number text check (length(permit_number) <= 40),
  add column permit_expiry date;

-- Papers that are missing are not checked; papers that have run out stop the vehicle being used.
create function private.vehicle_papers_valid(v public.vehicles, p_until date) returns boolean
language sql immutable set search_path = '' as $$
  select (v.insurance_expiry is null or v.insurance_expiry >= p_until)
     and (v.permit_expiry is null or v.permit_expiry >= p_until);
$$;

alter table public.vehicle_pricing
  add column base_fare numeric(10, 2) not null default 0 check (base_fare >= 0),
  add column per_stop_charge numeric(10, 2) not null default 0 check (per_stop_charge >= 0),
  add column discount_percent numeric(5, 2) not null default 0 check (discount_percent between 0 and 90);

-- ================================================================ bookings
create sequence private.booking_number;
alter table public.bookings add column reminder_sent_at timestamptz;
create index bookings_status_start_idx on public.bookings (status, starts_at);
create index bookings_created_at_idx on public.bookings (created_at desc);

-- Notes on a booking. Staff only: customers never see these.
create table public.booking_notes (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  kind text not null check (kind in ('internal', 'info_request', 'driver_issue', 'override')),
  body text not null check (length(body) between 2 and 1000),
  author_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index booking_notes_booking_idx on public.booking_notes (booking_id, created_at desc);
alter table public.booking_notes enable row level security;
grant select on public.booking_notes to authenticated;
grant all on public.booking_notes to service_role;
create policy "travel staff read notes" on public.booking_notes for select to authenticated
  using ((select private.can_manage('kalai-travels')));

-- ================================================================ notifications
create or replace function private.notification_category(p_type text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_type like 'payment%' or p_type like 'refund%' then 'payment'
    when p_type in ('booking_driver_accepted', 'booking_driver_en_route', 'booking_driver_arrived',
                    'booking_trip_started', 'booking_trip_completed') or p_type like 'trip%' then 'trip'
    when p_type like 'booking%' then 'booking'
    else 'general' end;
$$;

-- Everyone who manages Kalai Travels: active admins of the business, and super admins.
create function private.notify_travel_staff(p_type text, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(r.user_id, p_type, p_data)
  from public.user_roles r
  join public.profiles p on p.id = r.user_id and p.status = 'active'
  left join public.admin_profiles a on a.user_id = r.user_id
  where r.role = 'SUPER_ADMIN' or (r.role = 'ADMIN' and a.is_active and 'kalai-travels' = any (a.business_slugs));
end $$;

create function private.notify_driver(p_driver uuid, p_type text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  select private.notify((select user_id from public.drivers where id = p_driver), p_type, p_data);
$$;

-- ================================================================ fares
-- Same as before, plus a base fare, a charge per extra stop, and a discount before tax.
drop function private.calculate_fare(uuid, timestamptz, timestamptz, int);
create function private.calculate_fare(p_vehicle uuid, p_start timestamptz, p_end timestamptz, p_distance int, p_stops int default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c public.vehicle_pricing;
  s public.company_settings;
  v_start timestamp := p_start at time zone 'Asia/Kolkata';
  v_end timestamp := p_end at time zone 'Asia/Kolkata';
  v_days int := (v_end::date - v_start::date) + 1;
  v_hours int := ceil(extract(epoch from p_end - p_start) / 3600);
  v_stops int := least(greatest(coalesce(p_stops, 0), 0), 5);
  v_nights int;
  v_quantity numeric;
  v_base numeric;
  v_extra_km int;
  v_lines jsonb := '[]';
  v_fee jsonb;
  v_subtotal numeric;
  v_discount numeric := 0;
  v_tax numeric := 0;
begin
  select * into c from public.vehicle_pricing where vehicle_id = p_vehicle and is_active;
  if not found or (c.model = 'per_km' and p_distance is null) then
    return jsonb_build_object('status', 'manual', 'lines', '[]'::jsonb, 'total', null, 'days', v_days, 'hours', v_hours);
  end if;
  select * into s from public.company_settings;

  if c.base_fare > 0 then
    v_lines := v_lines || jsonb_build_object('code', 'base_fare', 'amount', c.base_fare);
  end if;
  v_quantity := case c.model
    when 'per_km' then greatest(p_distance, coalesce(c.included_km_per_day, 0) * v_days)
    when 'hourly' then v_hours
    else v_days end;
  v_base := v_quantity * c.rate;
  v_lines := v_lines || jsonb_build_object('code', c.model, 'quantity', v_quantity, 'rate', c.rate, 'amount', v_base);

  if c.model <> 'per_km' and c.included_km_per_day is not null and c.extra_km_rate > 0 and p_distance is not null then
    v_extra_km := greatest(p_distance - c.included_km_per_day * v_days, 0);
    if v_extra_km > 0 then
      v_base := v_base + v_extra_km * c.extra_km_rate;
      v_lines := v_lines || jsonb_build_object('code', 'extra_km', 'quantity', v_extra_km, 'rate', c.extra_km_rate, 'amount', v_extra_km * c.extra_km_rate);
    end if;
  end if;

  if v_base + c.base_fare < c.minimum_charge then
    v_lines := v_lines || jsonb_build_object('code', 'minimum_charge', 'amount', c.minimum_charge - v_base - c.base_fare);
  end if;
  if v_stops > 0 and c.per_stop_charge > 0 then
    v_lines := v_lines || jsonb_build_object('code', 'stops', 'quantity', v_stops, 'rate', c.per_stop_charge, 'amount', v_stops * c.per_stop_charge);
  end if;
  if c.driver_allowance_per_day > 0 then
    v_lines := v_lines || jsonb_build_object('code', 'driver_allowance', 'quantity', v_days, 'rate', c.driver_allowance_per_day, 'amount', v_days * c.driver_allowance_per_day);
  end if;
  if c.night_charge > 0 then
    select count(*) into v_nights
    from generate_series((v_start::date - 1)::timestamp, v_end::date::timestamp, interval '1 day') d
    where tsrange(d + interval '22 hours', d + interval '29 hours') && tsrange(v_start, v_end);
    if v_nights > 0 then
      v_lines := v_lines || jsonb_build_object('code', 'night_charge', 'quantity', v_nights, 'rate', c.night_charge, 'amount', v_nights * c.night_charge);
    end if;
  end if;
  if c.toll_charge > 0 then v_lines := v_lines || jsonb_build_object('code', 'toll', 'amount', c.toll_charge); end if;
  if c.parking_charge > 0 then v_lines := v_lines || jsonb_build_object('code', 'parking', 'amount', c.parking_charge); end if;
  for v_fee in select * from jsonb_array_elements(c.extra_fees) loop
    v_lines := v_lines || jsonb_build_object('code', 'other', 'label', v_fee ->> 'label', 'amount', (v_fee ->> 'amount')::numeric);
  end loop;

  select sum((l ->> 'amount')::numeric) into v_subtotal from jsonb_array_elements(v_lines) l;
  if c.discount_percent > 0 then
    v_discount := round(v_subtotal * c.discount_percent / 100, 2);
    v_lines := v_lines || jsonb_build_object('code', 'discount', 'rate', c.discount_percent, 'amount', -v_discount);
    v_subtotal := v_subtotal - v_discount;
  end if;
  if s.tax_percent > 0 then
    v_tax := round(v_subtotal * s.tax_percent / 100, 2);
    v_lines := v_lines || jsonb_build_object('code', 'tax', 'label', s.tax_label, 'rate', s.tax_percent, 'amount', v_tax);
  end if;
  return jsonb_build_object(
    'status', 'estimated', 'lines', v_lines, 'subtotal', round(v_subtotal, 2), 'discount', v_discount,
    'tax', v_tax, 'total', round(v_subtotal + v_tax, 2),
    'days', v_days, 'hours', v_hours,
    'toll_at_actual', c.toll_charge is null, 'parking_at_actual', c.parking_charge is null,
    'waiting_rate', c.waiting_rate_per_hour);
end $$;

-- ================================================================ which vehicles customers may book
drop function public.vehicle_catalog();
create function public.vehicle_catalog()
returns table (
  id uuid, name text, vehicle_group public.vehicle_group, category_en text, category_ta text,
  seats smallint, luggage_bags smallint, has_ac boolean, features text[],
  description_en text, description_ta text, images text[],
  pricing_model public.pricing_model, rate numeric, model text
) language sql stable security definer set search_path = '' as $$
  select v.id, v.name, c.vehicle_group, c.name_en, c.name_ta, v.seats, v.luggage_bags, v.has_ac, v.features,
    v.description_en, v.description_ta,
    coalesce((select array_agg(i.path order by i.sort_order, i.created_at) from public.vehicle_images i where i.vehicle_id = v.id), '{}'),
    p.model, p.rate, v.model
  from public.vehicles v
  join public.vehicle_categories c on c.id = v.category_id and c.is_active
  left join public.vehicle_pricing p on p.vehicle_id = v.id and p.is_active
  where v.status = 'active' and v.online_booking
    and private.vehicle_papers_valid(v, (now() at time zone 'Asia/Kolkata')::date)
  order by c.vehicle_group, c.sort_order, v.name;
$$;

create or replace function private.validate_trip_for(
  p_user uuid, p_vehicle uuid, p_type public.trip_type, p_start timestamptz, p_end timestamptz, p_distance int, p_passengers int
) returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare
  v public.vehicles;
  s public.company_settings;
  v_end timestamptz := private.trip_end(p_type, p_start, p_end, p_distance);
begin
  if private.role_of(p_user) is null then raise exception 'NOT_ALLOWED'; end if;
  select * into s from public.company_settings;
  if (p_type = 'airport' and not s.airport_transfers_enabled) or p_type = any (s.disabled_trip_types) then
    raise exception 'TRIP_TYPE_UNAVAILABLE';
  end if;
  select * into v from public.vehicles where id = p_vehicle and status = 'active' and online_booking;
  if not found then raise exception 'VEHICLE_UNAVAILABLE'; end if;
  if p_start is null or v_end is null or v_end <= p_start or v_end > p_start + interval '60 days' then raise exception 'INVALID_DATES'; end if;
  if p_start < now() + make_interval(hours => s.minimum_notice_hours) then raise exception 'TOO_SOON'; end if;
  if p_start > now() + interval '1 year' then raise exception 'INVALID_DATES'; end if;
  if not private.vehicle_papers_valid(v, (v_end at time zone 'Asia/Kolkata')::date) then raise exception 'VEHICLE_UNAVAILABLE'; end if;
  if p_passengers is null or p_passengers < 1 then raise exception 'INVALID_INPUT'; end if;
  if p_passengers > v.seats then raise exception 'NOT_ENOUGH_SEATS'; end if;
  if not private.vehicle_is_free(p_vehicle, tstzrange(p_start, v_end)) then raise exception 'VEHICLE_UNAVAILABLE'; end if;
  return v_end;
end $$;

-- A fare estimate for the server, which measured the distance itself.
drop function public.quote_trip_for(uuid, uuid, public.trip_type, timestamptz, timestamptz, int, int);
create function public.quote_trip_for(
  p_user uuid, p_vehicle uuid, p_trip_type public.trip_type, p_starts_at timestamptz, p_ends_at timestamptz,
  p_distance_km int, p_passengers int, p_stops int default 0
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_end timestamptz;
begin
  v_end := private.validate_trip_for(p_user, p_vehicle, p_trip_type, p_starts_at, p_ends_at, p_distance_km, p_passengers);
  return private.calculate_fare(p_vehicle, p_starts_at, v_end, p_distance_km, p_stops) || jsonb_build_object('ends_at', v_end);
end $$;

-- The customer's own estimate, for when the server has not measured the route. Now counts stops.
drop function public.quote_trip(uuid, public.trip_type, timestamptz, timestamptz, int, int);
create function public.quote_trip(
  p_vehicle uuid, p_trip_type public.trip_type, p_starts_at timestamptz, p_ends_at timestamptz,
  p_distance_km int, p_passengers int, p_stops int default 0
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_end timestamptz;
begin
  v_end := private.validate_trip(p_vehicle, p_trip_type, p_starts_at, p_ends_at, p_distance_km, p_passengers);
  return private.calculate_fare(p_vehicle, p_starts_at, v_end, p_distance_km, p_stops) || jsonb_build_object('ends_at', v_end);
end $$;

-- ================================================================ creating bookings
-- Same checks as before. New: KLT-YYYY-NNNNNN references, the payment policy, stop charges,
-- and a notification to travel staff for every new booking.
create or replace function private.create_booking_core(
  p_user uuid, p_request_id uuid, p_vehicle uuid, p_trip_type public.trip_type, p_pickup text, p_drop text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_distance_km int, p_passengers int,
  p_contact_name text, p_contact_phone text, p_contact_email text, p_requirements text,
  p_payment_method public.payment_method, p_passenger_names text[], p_luggage int, p_stops text[], p_route jsonb
) returns table (id uuid, reference text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  s public.company_settings;
  v_end timestamptz;
  v_fare jsonb;
  v_id uuid;
  v_reference text;
  v_stops text[];
  v_status public.booking_status := 'pending';
begin
  if p_user is null or private.role_of(p_user) is null then raise exception 'NOT_ALLOWED'; end if;
  select * into s from public.company_settings;
  -- One request at a time per customer, so limits and retries are counted correctly.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 1));

  -- A retried request returns the booking it already created.
  return query select b.id, b.reference from public.bookings b where b.customer_id = p_user and b.request_id = p_request_id;
  if found then return; end if;

  if (select count(*) from public.bookings b where b.customer_id = p_user
      and b.status in ('pending', 'awaiting_payment', 'payment_failed')) >= 5
     or (select count(*) from public.bookings b where b.customer_id = p_user and b.created_at > now() - interval '1 day') >= 10 then
    raise exception 'TOO_MANY_BOOKINGS';
  end if;
  if (p_payment_method = 'online' and not s.online_payment_enabled)
     or (p_payment_method = 'cash' and not s.cash_payment_enabled) then
    raise exception 'PAYMENT_METHOD_UNAVAILABLE';
  end if;
  if p_luggage is not null and (p_luggage < 0 or p_luggage > 100) then raise exception 'INVALID_INPUT'; end if;
  select coalesce(array_agg(trim(x)), '{}') into v_stops from unnest(coalesce(p_stops, '{}')) x where length(trim(x)) between 3 and 200;
  if cardinality(v_stops) > 5 then raise exception 'INVALID_INPUT'; end if;

  perform 1 from public.vehicles v where v.id = p_vehicle for update;
  v_end := private.validate_trip_for(p_user, p_vehicle, p_trip_type, p_starts_at, p_ends_at, p_distance_km, p_passengers);
  if exists (select 1 from public.bookings b where b.customer_id = p_user and b.vehicle_id = p_vehicle
             and b.status not in ('cancelled', 'rejected', 'trip_completed')
             and tstzrange(b.starts_at, b.ends_at) && tstzrange(p_starts_at, v_end)) then
    raise exception 'DUPLICATE_BOOKING';
  end if;

  v_fare := private.calculate_fare(p_vehicle, p_starts_at, v_end, p_distance_km, cardinality(v_stops));
  -- Paying straight away needs a price the customer could not have influenced.
  if p_payment_method = 'online' and s.payment_policy <> 'after_confirmation'
     and v_fare ->> 'status' = 'estimated' and p_route is not null then
    v_status := 'awaiting_payment';
  end if;
  loop
    v_reference := 'KLT-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('private.booking_number')::text, 6, '0');
    exit when not exists (select 1 from public.bookings b where b.reference = v_reference);
  end loop;

  insert into public.bookings (reference, customer_id, vehicle_id, vehicle_name, trip_type, pickup_location, drop_location,
    starts_at, ends_at, distance_km, passenger_count, contact_name, contact_phone, contact_email, requirements,
    estimate, estimated_total, payment_method, request_id, luggage_bags, stops,
    route_source, duration_minutes, route_polyline, pickup_lat, pickup_lng, drop_lat, drop_lng, status)
  values (v_reference, p_user, p_vehicle, (select v.name from public.vehicles v where v.id = p_vehicle), p_trip_type,
    trim(p_pickup), trim(p_drop), p_starts_at, v_end, p_distance_km, p_passengers, trim(p_contact_name), trim(p_contact_phone),
    lower(trim(p_contact_email)), nullif(trim(p_requirements), ''), v_fare, (v_fare ->> 'total')::numeric,
    coalesce(p_payment_method, 'pay_later'), p_request_id, p_luggage, v_stops,
    case when p_route is null then 'customer' else 'maps' end,
    (p_route ->> 'duration_minutes')::int, p_route ->> 'polyline',
    (p_route ->> 'pickup_lat')::numeric, (p_route ->> 'pickup_lng')::numeric,
    (p_route ->> 'drop_lat')::numeric, (p_route ->> 'drop_lng')::numeric, v_status)
  returning bookings.id into v_id;

  insert into public.booking_passengers (booking_id, full_name)
  select v_id, trim(n) from unnest(coalesce(p_passenger_names, '{}')) with ordinality as t(n, i)
  where length(trim(n)) between 2 and 80 and i <= p_passengers;

  perform private.record_status_by(v_id, v_status, null, p_user);
  perform private.notify_travel_staff('staff_new_booking', jsonb_build_object('booking_id', v_id, 'reference', v_reference));
  return query select v_id, v_reference;
end $$;

-- ================================================================ payment policy
create or replace function private.online_amount_due(b public.bookings) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.company_settings;
  v_price numeric := coalesce(b.final_fare, b.estimated_total);
  v_paid numeric;
  v_unconfirmed boolean := b.status in ('pending', 'awaiting_payment', 'payment_failed');
  v_target numeric;
begin
  select * into s from public.company_settings;
  if not s.online_payment_enabled then return null; end if;
  if b.status in ('cancelled', 'rejected', 'cancellation_requested') then return null; end if;
  if v_price is null then return null; end if;
  -- Staff confirm first, then the customer pays.
  if s.payment_policy = 'after_confirmation' and v_unconfirmed then return null; end if;
  if b.final_fare is null and b.route_source <> 'maps' and v_unconfirmed then return null; end if;
  select coalesce(sum(amount), 0) into v_paid from public.payments where booking_id = b.id;
  -- An advance before confirmation; the remaining balance after it.
  v_target := case when s.payment_policy = 'advance' and v_unconfirmed
    then round(v_price * s.advance_percent / 100, 2) else v_price end;
  return case when v_target - v_paid > 0 then round(v_target - v_paid, 2) end;
end $$;

-- Refunds: super admins, and admins given the refund permission.
create or replace function public.request_refund(p_payment uuid, p_amount numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments;
  v_left numeric;
  v_id uuid;
begin
  if not private.can_refund() then raise exception 'NOT_ALLOWED'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'REASON_NEEDED'; end if;
  select * into p from public.payments where id = p_payment for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select p.amount - coalesce(sum(amount), 0) into v_left from public.refunds where payment_id = p.id and status <> 'failed';
  if p_amount is null or p_amount <= 0 or round(p_amount, 2) > v_left then raise exception 'REFUND_TOO_LARGE'; end if;
  insert into public.refunds (payment_id, booking_id, amount, reason, status, requested_by)
  values (p.id, p.booking_id, round(p_amount, 2), left(trim(p_reason), 300),
    (case when p.method = 'cash' then 'processed' else 'requested' end)::public.refund_status, (select auth.uid()))
  returning id into v_id;
  perform private.refresh_payment_status(p.booking_id);
  perform private.notify((select customer_id from public.bookings where id = p.booking_id),
    case when p.method = 'cash' then 'refund_processed' else 'refund_started' end,
    jsonb_build_object('booking_id', p.booking_id, 'reference', (select reference from public.bookings where id = p.booking_id), 'amount', round(p_amount, 2)));
  return jsonb_build_object('id', v_id, 'method', p.method, 'provider_payment_id', p.provider_reference, 'amount', round(p_amount, 2));
end $$;

-- ================================================================ assigning vehicles and drivers
-- Same as before, plus: the driver must be verified and the vehicle's papers valid for the whole trip.
create or replace function private.reserve(b public.bookings, p_vehicle uuid, p_driver uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.vehicles v where v.id = p_vehicle and v.status = 'active' and v.seats >= b.passenger_count
                 and private.vehicle_papers_valid(v, (b.ends_at at time zone 'Asia/Kolkata')::date)) then
    raise exception 'VEHICLE_UNSUITABLE';
  end if;
  if p_driver is not null and not exists (
    select 1 from public.drivers d left join public.driver_profiles p on p.driver_id = d.id
    where d.id = p_driver and d.status = 'active'
      and (p.licence_expiry is null or p.licence_expiry >= (b.ends_at at time zone 'Asia/Kolkata')::date)) then
    raise exception 'DRIVER_UNSUITABLE';
  end if;
  update public.booking_assignments set is_active = false where booking_id = b.id and is_active;
  insert into public.booking_assignments (booking_id, vehicle_id, driver_id, period)
  values (b.id, p_vehicle, p_driver, tstzrange(b.starts_at, b.ends_at));
exception when exclusion_violation then
  if sqlerrm like '%driver_not_double_booked%' then raise exception 'DRIVER_UNAVAILABLE'; end if;
  raise exception 'VEHICLE_UNAVAILABLE';
end $$;

-- Same as before, plus: a driver who is taken off a trip is told.
create or replace function public.assign_booking(p_booking uuid, p_vehicle uuid, p_driver uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings := private.lock_booking(p_booking);
  v_previous uuid;
  v_data jsonb := jsonb_build_object('booking_id', b.id, 'reference', b.reference);
begin
  if b.status not in ('pending', 'confirmed', 'vehicle_assigned', 'driver_assigned', 'driver_accepted') then raise exception 'INVALID_STATUS'; end if;
  select driver_id into v_previous from public.booking_assignments where booking_id = b.id and is_active;
  perform private.reserve(b, p_vehicle, p_driver);
  if p_driver is not null and p_driver is not distinct from v_previous and b.status = 'driver_accepted' then
    -- Same driver, different vehicle: they already accepted, so the trip stays accepted.
    perform private.record_status(p_booking, 'driver_accepted', 'Vehicle changed');
  else
    perform private.record_status(p_booking, case when p_driver is null then 'vehicle_assigned' else 'driver_assigned' end::public.booking_status, null);
  end if;
  if v_previous is not null and v_previous is distinct from p_driver then
    perform private.notify_driver(v_previous, 'trip_unassigned', v_data);
  end if;
  if p_driver is not null and p_driver is distinct from v_previous then
    perform private.notify_driver(p_driver, 'trip_assigned', v_data);
  end if;
end $$;

-- Same as before, plus: staff hear when a driver accepts.
create or replace function private.move_trip(b public.bookings, p_status public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (
    (b.status = 'driver_assigned' and p_status in ('driver_accepted', 'trip_started')) or
    (b.status = 'driver_accepted' and p_status in ('driver_en_route', 'trip_started')) or
    (b.status = 'driver_en_route' and p_status in ('driver_arrived', 'trip_started')) or
    (b.status = 'driver_arrived' and p_status = 'trip_started') or
    (b.status = 'trip_started' and p_status = 'trip_completed')) then
    raise exception 'INVALID_STATUS';
  end if;
  if p_status in ('driver_en_route', 'driver_arrived', 'trip_started') and now() < b.starts_at - interval '12 hours' then
    raise exception 'TOO_EARLY';
  end if;
  if p_status = 'trip_completed' then
    -- Finishing early frees the vehicle and driver for other trips.
    update public.booking_assignments set period = tstzrange(lower(period), greatest(least(upper(period), now()), lower(period) + interval '1 minute'))
    where booking_id = b.id and is_active;
  end if;
  perform private.record_status(b.id, p_status, null);
  if p_status in ('driver_accepted', 'trip_completed') then
    perform private.notify_travel_staff('staff_' || p_status, jsonb_build_object('booking_id', b.id, 'reference', b.reference));
  end if;
end $$;

-- Same as before, plus: the decline is kept, and staff are told so they can reassign.
create or replace function public.driver_decline_trip(p_booking uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_driver uuid := private.current_driver();
begin
  if v_driver is null or not exists (select 1 from public.booking_assignments a
                 where a.booking_id = p_booking and a.is_active and a.driver_id = v_driver) then
    raise exception 'NOT_FOUND';
  end if;
  select * into b from public.bookings where id = p_booking for update;
  if b.status not in ('driver_assigned', 'driver_accepted') then raise exception 'INVALID_STATUS'; end if;
  update public.booking_assignments set driver_id = null where booking_id = p_booking and is_active;
  insert into public.assignment_declines (booking_id, driver_id, reason) values (p_booking, v_driver, left(nullif(trim(p_reason), ''), 300));
  perform private.record_status(p_booking, 'vehicle_assigned', left('Driver declined' || coalesce(': ' || nullif(trim(p_reason), ''), ''), 300));
  perform private.notify_travel_staff('staff_driver_declined', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
end $$;

-- A driver's own trips, with only what the job needs. No fares, emails, or past phone numbers.
drop function public.driver_trips();
create function public.driver_trips()
returns table (
  id uuid, reference text, status public.booking_status, trip_type public.trip_type, pickup_location text, drop_location text,
  starts_at timestamptz, ends_at timestamptz, passenger_count smallint, contact_name text, contact_phone text,
  requirements text, vehicle_name text, registration_number text, stops text[], luggage_bags smallint,
  payment_status public.payment_status, distance_km int, duration_minutes int,
  pickup_lat numeric, pickup_lng numeric, drop_lat numeric, drop_lng numeric, vehicle_model text
) language sql stable security definer set search_path = '' as $$
  select b.id, b.reference, b.status, b.trip_type, b.pickup_location, b.drop_location, b.starts_at, b.ends_at, b.passenger_count,
    b.contact_name,
    case when b.status in ('driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started') then b.contact_phone end,
    b.requirements, v.name, v.registration_number, b.stops, b.luggage_bags,
    b.payment_status, b.distance_km, b.duration_minutes, b.pickup_lat, b.pickup_lng, b.drop_lat, b.drop_lng, v.model
  from public.booking_assignments a
  join public.bookings b on b.id = a.booking_id
  join public.vehicles v on v.id = a.vehicle_id
  where a.is_active and a.driver_id = private.current_driver()
    and b.status in ('driver_assigned', 'driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started', 'trip_completed')
  order by b.starts_at desc;
$$;

-- The driver's own record, for the driver portal. Works for every status, so a driver
-- waiting for approval or suspended can see why.
create function public.driver_self() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.drivers; p public.driver_profiles; v public.vehicles;
begin
  select * into d from public.drivers where id = private.own_driver();
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into p from public.driver_profiles where driver_id = d.id;
  select * into v from public.vehicles where id = d.default_vehicle_id;
  return jsonb_build_object(
    'id', d.id, 'full_name', d.full_name, 'phone', d.phone, 'email', d.email, 'status', d.status,
    'status_reason', d.status_reason, 'employee_code', d.employee_code, 'experience_years', d.experience_years,
    'verified_at', d.verified_at, 'created_at', d.created_at,
    'licence_number', p.licence_number, 'licence_expiry', p.licence_expiry, 'address', p.address,
    'photo_path', p.photo_path, 'date_of_birth', p.date_of_birth,
    'emergency_contact_name', p.emergency_contact_name, 'emergency_contact_phone', p.emergency_contact_phone,
    'vehicle', case when v.id is not null then jsonb_build_object('name', v.name, 'registration_number', v.registration_number,
      'model', v.model, 'seats', v.seats, 'has_ac', v.has_ac, 'status', v.status) end);
end $$;

-- A driver reports a problem on one of their trips. Staff are told at once.
create function public.driver_report_issue(p_booking uuid, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_driver uuid := private.current_driver(); b public.bookings;
begin
  if v_driver is null or not exists (select 1 from public.booking_assignments a
                 where a.booking_id = p_booking and a.is_active and a.driver_id = v_driver) then
    raise exception 'NOT_FOUND';
  end if;
  if length(trim(coalesce(p_message, ''))) not between 5 and 1000 then raise exception 'INVALID_INPUT'; end if;
  if (select count(*) from public.booking_notes n where n.booking_id = p_booking and n.author_id = (select auth.uid())
      and n.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'RATE_LIMITED';
  end if;
  select * into b from public.bookings where id = p_booking;
  insert into public.booking_notes (booking_id, kind, body, author_id) values (p_booking, 'driver_issue', trim(p_message), (select auth.uid()));
  perform private.notify_travel_staff('staff_trip_issue', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
end $$;

-- ================================================================ driver verification
-- Staff approve or reject one uploaded paper.
create function public.review_driver_document(p_document uuid, p_status text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare doc public.driver_documents;
begin
  if not private.can_manage_drivers() then raise exception 'NOT_ALLOWED'; end if;
  if p_status not in ('approved', 'rejected') then raise exception 'INVALID_INPUT'; end if;
  if p_status = 'rejected' and length(trim(coalesce(p_note, ''))) < 3 then raise exception 'REASON_NEEDED'; end if;
  update public.driver_documents set status = p_status, review_note = left(nullif(trim(p_note), ''), 300),
    reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = p_document returning * into doc;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform private.notify_driver(doc.driver_id, 'driver_document_' || p_status, jsonb_build_object('kind', doc.kind));
end $$;

-- Approve, suspend, reactivate or reject a driver. Approval needs a valid licence that staff checked.
-- A driver who stops being active is taken off trips that have not started; staff are told.
create function public.set_driver_status(p_driver uuid, p_status public.driver_status, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.drivers;
  p public.driver_profiles;
  r record;
begin
  if not private.can_manage_drivers() then raise exception 'NOT_ALLOWED'; end if;
  select * into d from public.drivers where id = p_driver for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_status in ('suspended', 'rejected') and length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'REASON_NEEDED'; end if;
  if p_status = 'active' then
    select * into p from public.driver_profiles where driver_id = p_driver;
    if p.licence_number is null or p.licence_expiry is null then raise exception 'LICENCE_NEEDED'; end if;
    if p.licence_expiry < (now() at time zone 'Asia/Kolkata')::date then raise exception 'LICENCE_EXPIRED'; end if;
    if not exists (select 1 from public.driver_documents where driver_id = p_driver and kind = 'licence' and status = 'approved') then
      raise exception 'LICENCE_NOT_VERIFIED';
    end if;
  end if;
  update public.drivers set status = p_status, status_reason = left(nullif(trim(p_reason), ''), 300),
    verified_at = case when p_status = 'active' and d.status <> 'active' then now() else verified_at end,
    verified_by = case when p_status = 'active' and d.status <> 'active' then (select auth.uid()) else verified_by end
  where id = p_driver;

  if p_status <> 'active' then
    for r in select b.id, b.reference from public.booking_assignments a join public.bookings b on b.id = a.booking_id
             where a.driver_id = p_driver and a.is_active and b.status in ('driver_assigned', 'driver_accepted') for update of a loop
      update public.booking_assignments set driver_id = null where booking_id = r.id and is_active;
      perform private.record_status(r.id, 'vehicle_assigned', 'Driver no longer available');
      perform private.notify_travel_staff('staff_driver_removed', jsonb_build_object('booking_id', r.id, 'reference', r.reference));
    end loop;
  end if;
  if p_status is distinct from d.status then
    perform private.notify(d.user_id, 'driver_status_' || p_status, '{}'::jsonb);
  end if;
end $$;

-- ================================================================ staff booking actions
-- A note for staff only.
create function public.add_booking_note(p_booking uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.lock_booking(p_booking);
begin
  if length(trim(coalesce(p_body, ''))) not between 2 and 1000 then raise exception 'INVALID_INPUT'; end if;
  insert into public.booking_notes (booking_id, kind, body, author_id) values (b.id, 'internal', trim(p_body), (select auth.uid()));
end $$;

-- Ask the customer for something missing. The question appears on their booking timeline.
create function public.request_booking_info(p_booking uuid, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.lock_booking(p_booking); v_note text;
begin
  if b.status in ('trip_completed', 'cancelled', 'rejected') then raise exception 'INVALID_STATUS'; end if;
  if length(trim(coalesce(p_message, ''))) not between 5 and 280 then raise exception 'INVALID_INPUT'; end if;
  v_note := trim(p_message);
  insert into public.booking_notes (booking_id, kind, body, author_id) values (b.id, 'info_request', v_note, (select auth.uid()));
  update public.bookings set status_note = v_note where id = b.id;
  insert into public.booking_status_history (booking_id, status, note, changed_by) values (b.id, b.status, v_note, (select auth.uid()));
  perform private.notify(b.customer_id, 'booking_info_requested', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
end $$;

-- Super admins only, with a reason that is kept: settles a booking when the normal steps cannot.
-- Never touches payments.
create function public.override_booking(p_booking uuid, p_status public.booking_status, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_driver uuid; v_reason text := trim(coalesce(p_reason, ''));
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  if length(v_reason) not between 10 and 500 then raise exception 'REASON_NEEDED'; end if;
  if p_status not in ('pending', 'confirmed', 'cancelled', 'rejected', 'trip_completed') then raise exception 'INVALID_INPUT'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if b.status = p_status then raise exception 'INVALID_STATUS'; end if;
  select driver_id into v_driver from public.booking_assignments where booking_id = b.id and is_active;

  if p_status = 'confirmed' then
    perform private.reserve(b, b.vehicle_id, null);
  elsif p_status = 'trip_completed' then
    update public.booking_assignments set period = tstzrange(lower(period), greatest(least(upper(period), now()), lower(period) + interval '1 minute'))
    where booking_id = b.id and is_active;
  else
    update public.booking_assignments set is_active = false where booking_id = b.id and is_active;
  end if;

  perform private.record_status(b.id, p_status, left('Changed by a super admin: ' || v_reason, 300));
  insert into public.booking_notes (booking_id, kind, body, author_id)
  values (b.id, 'override', b.status || ' → ' || p_status || ': ' || v_reason, (select auth.uid()));
  insert into public.activity_logs (actor_id, action, entity, entity_id, changed, reason)
  values ((select auth.uid()), 'override', 'bookings', b.id::text, array['status'], v_reason);
  if v_driver is not null and p_status in ('cancelled', 'rejected', 'pending', 'confirmed') then
    perform private.notify_driver(v_driver, 'trip_cancelled', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
  end if;
end $$;

-- Same as before, plus: the driver hears when their trip is cancelled.
create or replace function public.cancel_booking(p_booking uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_quote jsonb; v_driver uuid;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if private.can_manage('kalai-travels') then
    if b.status in ('trip_completed', 'cancelled', 'rejected') then raise exception 'INVALID_STATUS'; end if;
  elsif b.customer_id = (select auth.uid()) and private.current_app_role() is not null then
    v_quote := public.cancellation_quote(p_booking);
    if v_quote ->> 'action' = 'request' then raise exception 'TOO_LATE_TO_CANCEL'; end if;
    if v_quote ->> 'action' <> 'cancel' then raise exception 'INVALID_STATUS'; end if;
    update public.bookings set cancellation_fee = nullif((v_quote ->> 'fee')::numeric, 0) where id = p_booking;
  else
    raise exception 'NOT_FOUND';
  end if;
  select driver_id into v_driver from public.booking_assignments where booking_id = p_booking and is_active;
  update public.booking_assignments set is_active = false where booking_id = p_booking and is_active;
  perform private.record_status(p_booking, 'cancelled', left(nullif(trim(p_reason), ''), 300));
  if v_driver is not null then
    perform private.notify_driver(v_driver, 'trip_cancelled', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
  end if;
  if not private.can_manage('kalai-travels') then
    perform private.notify_travel_staff('staff_booking_cancelled', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
  end if;
end $$;

-- Same as before, plus: staff are told a decision is waiting.
create or replace function public.request_cancellation(p_booking uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = p_booking and customer_id = (select auth.uid()) for update;
  if not found or private.current_app_role() is null then raise exception 'NOT_FOUND'; end if;
  if public.cancellation_quote(p_booking) ->> 'action' <> 'request' then raise exception 'INVALID_STATUS'; end if;
  perform private.record_status(p_booking, 'cancellation_requested', left(nullif(trim(p_reason), ''), 300));
  perform private.notify_travel_staff('staff_cancellation_requested', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
end $$;

-- ================================================================ reminders
-- Server only, run by a daily scheduled job: reminds customers and drivers of trips starting
-- within the next 24 hours. Each booking is reminded once.
create function public.send_trip_reminders() returns int
language plpgsql security definer set search_path = '' as $$
declare r record; v_count int := 0;
begin
  for r in select b.id, b.reference, b.customer_id, a.driver_id from public.bookings b
           left join public.booking_assignments a on a.booking_id = b.id and a.is_active
           where b.reminder_sent_at is null and b.starts_at between now() and now() + interval '24 hours'
             and b.status in ('confirmed', 'vehicle_assigned', 'driver_assigned', 'driver_accepted')
           for update of b skip locked loop
    perform private.notify(r.customer_id, 'booking_reminder', jsonb_build_object('booking_id', r.id, 'reference', r.reference));
    if r.driver_id is not null then
      perform private.notify_driver(r.driver_id, 'trip_reminder', jsonb_build_object('booking_id', r.id, 'reference', r.reference));
    end if;
    update public.bookings set reminder_sent_at = now() where id = r.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- ================================================================ staff dashboards
-- How many bookings are in each status, for the booking overview.
create function public.booking_status_counts() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_manage('kalai-travels') then raise exception 'NOT_ALLOWED'; end if;
  return jsonb_build_object(
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from public.bookings group by status) s),
    'total', (select count(*) from public.bookings),
    'new_today', (select count(*) from public.bookings where created_at >= date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'));
end $$;

-- Reports for a date range. p_business narrows to one business; null means every business
-- the caller manages. Every figure comes from recorded rows.
drop function public.admin_report(date, date);
create function public.admin_report(p_from date, p_to date, p_business text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Asia/Kolkata';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Kolkata';
  v_range tstzrange;
  v_hours numeric;
  v_travel boolean;
begin
  if not private.is_staff() then raise exception 'NOT_ALLOWED'; end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'INVALID_DATES'; end if;
  if p_business is not null and not private.can_manage(p_business) then raise exception 'NOT_ALLOWED'; end if;
  v_range := tstzrange(v_from, v_to);
  v_hours := extract(epoch from v_to - v_from) / 3600;
  v_travel := private.can_manage('kalai-travels') and coalesce(p_business, 'kalai-travels') = 'kalai-travels';

  return jsonb_build_object(
    'travel', case when v_travel then jsonb_build_object(
      'bookings_by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from
        (select status, count(*) n from public.bookings where created_at >= v_from and created_at < v_to group by status) s),
      'bookings_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'count', n) order by d), '[]') from
        (select (created_at at time zone 'Asia/Kolkata')::date d, count(*) n from public.bookings
         where created_at >= v_from and created_at < v_to group by 1) x),
      'conversion', jsonb_build_object(
        'created', (select count(*) from public.bookings where created_at >= v_from and created_at < v_to),
        'confirmed', (select count(*) from public.bookings b where b.created_at >= v_from and b.created_at < v_to
          and exists (select 1 from public.booking_status_history h where h.booking_id = b.id and h.status = 'confirmed')),
        'completed', (select count(*) from public.bookings where created_at >= v_from and created_at < v_to and status = 'trip_completed')),
      'payments_received', (select coalesce(sum(amount), 0) from public.payments where created_at >= v_from and created_at < v_to),
      'payments_by_method', (select coalesce(jsonb_object_agg(method, total), '{}') from
        (select method, sum(amount) total from public.payments where created_at >= v_from and created_at < v_to group by method) m),
      'refunds', (select jsonb_build_object('count', count(*), 'processed', coalesce(sum(amount) filter (where status = 'processed'), 0),
          'open', coalesce(sum(amount) filter (where status in ('requested', 'processing')), 0),
          'failed', count(*) filter (where status = 'failed'))
        from public.refunds where created_at >= v_from and created_at < v_to),
      'payment_attempts', (select coalesce(jsonb_object_agg(status, n), '{}') from
        (select status, count(*) n from public.payment_orders where created_at >= v_from and created_at < v_to group by status) o),
      -- Still owed on bookings that are going ahead, whenever they were made.
      'pending_payments', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(due), 0)) from
        (select coalesce(b.final_fare, b.estimated_total) - coalesce((select sum(amount) from public.payments p where p.booking_id = b.id), 0) due
         from public.bookings b where b.status not in ('cancelled', 'rejected') and coalesce(b.final_fare, b.estimated_total) is not null) x
        where due > 0),
      'upcoming_trips', (select count(*) from public.bookings where starts_at > now()
        and status in ('confirmed', 'vehicle_assigned', 'driver_assigned', 'driver_accepted')),
      'active_trips', (select count(*) from public.bookings where status in ('driver_en_route', 'driver_arrived', 'trip_started')),
      'cancellations', (select jsonb_build_object(
          'count', count(*),
          'by_customer', count(*) filter (where h.changed_by = b.customer_id),
          'by_staff', count(*) filter (where h.changed_by is distinct from b.customer_id),
          'fees', coalesce(sum(b.cancellation_fee), 0))
        from public.bookings b join public.booking_status_history h on h.booking_id = b.id and h.status = 'cancelled'
        where h.created_at >= v_from and h.created_at < v_to),
      'vehicle_utilization', (select coalesce(jsonb_agg(t order by t.hours desc, t.name), '[]') from
        (select v.name, v.registration_number,
           count(distinct a.booking_id) filter (where b.status = 'trip_completed') trips,
           round(coalesce(sum(extract(epoch from upper(a.period * v_range) - lower(a.period * v_range)) / 3600)
             filter (where a.id is not null and not isempty(a.period * v_range)), 0), 1) hours,
           round(100 * coalesce(sum(extract(epoch from upper(a.period * v_range) - lower(a.period * v_range)) / 3600)
             filter (where a.id is not null and not isempty(a.period * v_range)), 0) / v_hours, 1) percent
         from public.vehicles v
         left join public.booking_assignments a on a.vehicle_id = v.id and a.is_active and a.period && v_range
         left join public.bookings b on b.id = a.booking_id
         group by v.id) t),
      'driver_utilization', (select coalesce(jsonb_agg(t order by t.trips desc, t.name), '[]') from
        (select d.full_name name, d.status,
           count(distinct a.booking_id) filter (where b.status = 'trip_completed') trips,
           (select count(*) from public.assignment_declines x where x.driver_id = d.id and x.created_at >= v_from and x.created_at < v_to) declines,
           round(coalesce(sum(extract(epoch from upper(a.period * v_range) - lower(a.period * v_range)) / 3600)
             filter (where a.id is not null and not isempty(a.period * v_range)), 0), 1) hours,
           coalesce(sum(b.distance_km) filter (where b.status = 'trip_completed'), 0) km
         from public.drivers d
         left join public.booking_assignments a on a.driver_id = d.id and a.is_active and a.period && v_range
         left join public.bookings b on b.id = a.booking_id
         group by d.id) t)
    ) end,
    'enquiries_by_business', (select coalesce(jsonb_object_agg(coalesce(business_slug, 'general'), n), '{}') from
      (select business_slug, count(*) n from public.customer_enquiries
       where created_at >= v_from and created_at < v_to
         and (business_slug is null or private.can_manage(business_slug))
         and (p_business is null or business_slug = p_business)
       group by business_slug) e),
    'enquiries_by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from
      (select status, count(*) n from public.customer_enquiries
       where created_at >= v_from and created_at < v_to
         and (business_slug is null or private.can_manage(business_slug))
         and (p_business is null or business_slug = p_business)
       group by status) e),
    'new_customers', case when p_business is null then (select count(*) from public.profiles p join public.user_roles r on r.user_id = p.id
      where r.role = 'CUSTOMER' and p.created_at >= v_from and p.created_at < v_to) end
  );
end $$;

-- ================================================================ admin accounts, now with the refund permission
drop function public.set_admin_account(uuid, public.app_role, boolean, boolean, text[]);
create function public.set_admin_account(
  p_user uuid, p_role public.app_role, p_is_active boolean, p_can_manage_drivers boolean, p_businesses text[],
  p_can_refund boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  -- Changing your own access could lock everyone out.
  if p_user = (select auth.uid()) then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if p_role not in ('ADMIN', 'SUPER_ADMIN', 'CUSTOMER') then raise exception 'INVALID_INPUT'; end if;
  if exists (select 1 from unnest(p_businesses) s where s not in (select slug from public.businesses)) then raise exception 'INVALID_INPUT'; end if;
  if exists (select 1 from public.drivers where user_id = p_user) then raise exception 'IS_DRIVER'; end if;

  update public.user_roles set role = p_role, updated_at = now() where user_id = p_user;
  if not found then raise exception 'NOT_FOUND'; end if;
  if p_role = 'CUSTOMER' then
    delete from public.admin_profiles where user_id = p_user;
  else
    insert into public.admin_profiles (user_id, is_active, can_manage_drivers, business_slugs, can_refund)
    values (p_user, p_is_active, p_can_manage_drivers, coalesce(p_businesses, '{}'), coalesce(p_can_refund, false))
    on conflict (user_id) do update set is_active = excluded.is_active,
      can_manage_drivers = excluded.can_manage_drivers, business_slugs = excluded.business_slugs, can_refund = excluded.can_refund;
  end if;
end $$;

-- ================================================================ permissions for all of the above
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function private.role_of(uuid), private.notification_category(text) to service_role;
grant usage on sequence private.booking_number to service_role;

grant execute on function private.current_app_role(), private.is_super_admin(), private.is_staff(),
  private.can_manage(text), private.can_manage_drivers(), private.current_driver(), private.own_driver(),
  private.can_refund() to authenticated;
grant execute on function public.vehicle_catalog() to anon, authenticated;
grant execute on function
  public.quote_trip(uuid, public.trip_type, timestamptz, timestamptz, int, int, int),
  public.create_booking(uuid, uuid, public.trip_type, text, text, timestamptz, timestamptz, int, int, text, text, text, text, public.payment_method, text[], int, text[]),
  public.cancel_booking(uuid, text),
  public.cancellation_quote(uuid),
  public.request_cancellation(uuid, text),
  public.decline_cancellation(uuid, text),
  public.booking_contact(uuid),
  public.payment_summary(uuid),
  public.trip_tracking(uuid),
  public.request_refund(uuid, numeric, text),
  public.confirm_booking(uuid),
  public.reject_booking(uuid, text),
  public.assign_booking(uuid, uuid, uuid),
  public.set_trip_status(uuid, public.booking_status),
  public.set_final_fare(uuid, numeric),
  public.record_cash_payment(uuid, numeric, text),
  public.add_booking_note(uuid, text),
  public.request_booking_info(uuid, text),
  public.override_booking(uuid, public.booking_status, text),
  public.booking_status_counts(),
  public.driver_trips(),
  public.driver_self(),
  public.driver_update_trip(uuid, public.booking_status),
  public.driver_decline_trip(uuid, text),
  public.driver_report_issue(uuid, text),
  public.driver_share_location(uuid, numeric, numeric, numeric, numeric, numeric),
  public.driver_update_phone(text),
  public.review_driver_document(uuid, text, text),
  public.set_driver_status(uuid, public.driver_status, text),
  public.set_admin_account(uuid, public.app_role, boolean, boolean, text[], boolean),
  public.link_driver_account(uuid, uuid),
  public.set_customer_status(uuid, public.account_status),
  public.admin_report(date, date, text)
to authenticated;
-- Server only (service role): create_booking_with_route, quote_trip_for, save_payment_order,
-- record_online_payment, record_payment_failure, update_refund, take_rate_limit, send_trip_reminders.
