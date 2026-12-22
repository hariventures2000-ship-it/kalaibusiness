-- Kalai Agency platform, part 6: verified routes, taxes, online payments and refunds,
-- the driver's progress, live trip location, cancellation rules, and notification choices.
-- Adds to what exists. Nothing here deletes data.

-- ================================================================ settings
-- Shown publicly like the rest of company_settings, so it holds rules, never secrets.
alter table public.company_settings
  add column tax_percent numeric(5, 2) not null default 0 check (tax_percent between 0 and 50),
  add column tax_label text not null default 'GST' check (length(tax_label) between 1 and 20),
  add column airport_transfers_enabled boolean not null default false,
  -- Also needs the payment provider's keys on the server. Both must be in place.
  add column online_payment_enabled boolean not null default false,
  -- Charged when a confirmed booking is cancelled before the cut-off.
  add column cancellation_fee_percent numeric(5, 2) not null default 0 check (cancellation_fee_percent between 0 and 100);

-- ================================================================ people
alter table public.profiles add column address text check (length(address) <= 300);
grant update (address) on public.profiles to authenticated;

-- The role of any account, by the same rules as current_app_role(). For server-side callers.
create function private.role_of(p_user uuid) returns public.app_role
language sql stable security definer set search_path = '' as $$
  select r.role
  from public.user_roles r
  join public.profiles p on p.id = r.user_id and p.status = 'active'
  left join public.admin_profiles a on a.user_id = r.user_id
  where r.user_id = p_user and (r.role <> 'ADMIN' or coalesce(a.is_active, false));
$$;

-- ================================================================ notification choices
create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  booking boolean not null default true,
  payment boolean not null default true,
  trip boolean not null default true,
  general boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger notification_preferences_touch before update on public.notification_preferences
  for each row execute function private.touch_updated_at();
alter table public.notification_preferences enable row level security;
-- user_id is included so the website can save with one upsert; the policies keep it the person's own.
grant select, insert, update (user_id, booking, payment, trip, general) on public.notification_preferences to authenticated;
grant all on public.notification_preferences to service_role;
create policy "people read their preferences" on public.notification_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy "people add their preferences" on public.notification_preferences for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "people change their preferences" on public.notification_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Which preference a notification type belongs to.
create function private.notification_category(p_type text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_type like 'payment%' or p_type like 'refund%' then 'payment'
    when p_type in ('booking_driver_accepted', 'booking_driver_en_route', 'booking_driver_arrived',
                    'booking_trip_started', 'booking_trip_completed', 'trip_assigned') then 'trip'
    when p_type like 'booking%' then 'booking'
    else 'general' end;
$$;

-- Same as before, but leaves out what the person switched off.
create or replace function private.notify(p_user uuid, p_type text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, data)
  select p_user, p_type, p_data
  where p_user is not null and coalesce((
    select case private.notification_category(p_type)
      when 'booking' then n.booking when 'payment' then n.payment when 'trip' then n.trip else n.general end
    from public.notification_preferences n where n.user_id = p_user), true);
$$;

-- ================================================================ bookings
alter table public.bookings
  add column luggage_bags smallint check (luggage_bags between 0 and 100),
  add column stops text[] not null default '{}' check (cardinality(stops) <= 5),
  -- 'customer': the distance the customer typed. 'maps': measured by the server along real roads.
  add column route_source text not null default 'customer' check (route_source in ('customer', 'maps')),
  add column duration_minutes int check (duration_minutes between 1 and 20000),
  add column route_polyline text check (length(route_polyline) <= 30000),
  add column pickup_lat numeric(9, 6) check (pickup_lat between -90 and 90),
  add column pickup_lng numeric(9, 6) check (pickup_lng between -180 and 180),
  add column drop_lat numeric(9, 6) check (drop_lat between -90 and 90),
  add column drop_lng numeric(9, 6) check (drop_lng between -180 and 180),
  add column cancellation_fee numeric(12, 2) check (cancellation_fee >= 0);

-- ---------------------------------------------------------------- fares, now with tax
create or replace function private.calculate_fare(p_vehicle uuid, p_start timestamptz, p_end timestamptz, p_distance int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c public.vehicle_pricing;
  s public.company_settings;
  v_start timestamp := p_start at time zone 'Asia/Kolkata';
  v_end timestamp := p_end at time zone 'Asia/Kolkata';
  v_days int := (v_end::date - v_start::date) + 1;
  v_hours int := ceil(extract(epoch from p_end - p_start) / 3600);
  v_nights int;
  v_quantity numeric;
  v_base numeric;
  v_extra_km int;
  v_lines jsonb := '[]';
  v_fee jsonb;
  v_subtotal numeric;
  v_tax numeric := 0;
begin
  select * into c from public.vehicle_pricing where vehicle_id = p_vehicle and is_active;
  if not found or (c.model = 'per_km' and p_distance is null) then
    return jsonb_build_object('status', 'manual', 'lines', '[]'::jsonb, 'total', null, 'days', v_days, 'hours', v_hours);
  end if;
  select * into s from public.company_settings;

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

  if v_base < c.minimum_charge then
    v_lines := v_lines || jsonb_build_object('code', 'minimum_charge', 'amount', c.minimum_charge - v_base);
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
  if s.tax_percent > 0 then
    v_tax := round(v_subtotal * s.tax_percent / 100, 2);
    v_lines := v_lines || jsonb_build_object('code', 'tax', 'label', s.tax_label, 'rate', s.tax_percent, 'amount', v_tax);
  end if;
  return jsonb_build_object(
    'status', 'estimated', 'lines', v_lines, 'subtotal', round(v_subtotal, 2), 'tax', v_tax, 'total', round(v_subtotal + v_tax, 2),
    'days', v_days, 'hours', v_hours,
    'toll_at_actual', c.toll_charge is null, 'parking_at_actual', c.parking_charge is null,
    'waiting_rate', c.waiting_rate_per_hour);
end $$;

-- ---------------------------------------------------------------- trip checks for any caller
create function private.validate_trip_for(
  p_user uuid, p_vehicle uuid, p_type public.trip_type, p_start timestamptz, p_end timestamptz, p_distance int, p_passengers int
) returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare
  v public.vehicles;
  s public.company_settings;
  v_end timestamptz := private.trip_end(p_type, p_start, p_end, p_distance);
begin
  if private.role_of(p_user) is null then raise exception 'NOT_ALLOWED'; end if;
  select * into s from public.company_settings;
  if p_type = 'airport' and not s.airport_transfers_enabled then raise exception 'TRIP_TYPE_UNAVAILABLE'; end if;
  select * into v from public.vehicles where id = p_vehicle and status = 'active';
  if not found then raise exception 'VEHICLE_UNAVAILABLE'; end if;
  if p_start is null or v_end is null or v_end <= p_start or v_end > p_start + interval '60 days' then raise exception 'INVALID_DATES'; end if;
  if p_start < now() + make_interval(hours => s.minimum_notice_hours) then raise exception 'TOO_SOON'; end if;
  if p_start > now() + interval '1 year' then raise exception 'INVALID_DATES'; end if;
  if p_passengers is null or p_passengers < 1 then raise exception 'INVALID_INPUT'; end if;
  if p_passengers > v.seats then raise exception 'NOT_ENOUGH_SEATS'; end if;
  if not private.vehicle_is_free(p_vehicle, tstzrange(p_start, v_end)) then raise exception 'VEHICLE_UNAVAILABLE'; end if;
  return v_end;
end $$;

-- An airport transfer is a single journey, like a one-way trip.
create or replace function private.trip_end(p_type public.trip_type, p_start timestamptz, p_end timestamptz, p_distance int)
returns timestamptz language sql immutable set search_path = '' as $$
  select case when p_type::text in ('one_way', 'airport')
    then p_start + make_interval(hours => coalesce(ceil(p_distance / 40.0)::int + 2, 12))
    else p_end end;
$$;

create or replace function private.validate_trip(
  p_vehicle uuid, p_type public.trip_type, p_start timestamptz, p_end timestamptz, p_distance int, p_passengers int
) returns timestamptz language sql stable security definer set search_path = '' as $$
  select private.validate_trip_for((select auth.uid()), p_vehicle, p_type, p_start, p_end, p_distance, p_passengers);
$$;

-- ---------------------------------------------------------------- status history
create function private.record_status_by(p_booking uuid, p_status public.booking_status, p_note text, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  update public.bookings set status = p_status, status_note = p_note where id = p_booking returning * into b;
  insert into public.booking_status_history (booking_id, status, note, changed_by) values (p_booking, p_status, p_note, p_actor);
  perform private.notify(b.customer_id, 'booking_' || p_status, jsonb_build_object('booking_id', b.id, 'reference', b.reference));
end $$;

create or replace function private.record_status(p_booking uuid, p_status public.booking_status, p_note text) returns void
language sql security definer set search_path = '' as $$
  select private.record_status_by(p_booking, p_status, p_note, (select auth.uid()));
$$;

-- ---------------------------------------------------------------- creating bookings
-- p_route is only ever given by the server, after measuring the route itself (see below).
create function private.create_booking_core(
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

  v_fare := private.calculate_fare(p_vehicle, p_starts_at, v_end, p_distance_km);
  -- Paying straight away needs a price the customer could not have influenced.
  if p_payment_method = 'online' and v_fare ->> 'status' = 'estimated' and p_route is not null then
    v_status := 'awaiting_payment';
  end if;
  loop
    v_reference := 'KT-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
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
  return query select v_id, v_reference;
end $$;

-- Customers call this one directly. The distance is what they typed.
drop function public.create_booking(uuid, uuid, public.trip_type, text, text, timestamptz, timestamptz, int, int, text, text, text, text, public.payment_method, text[]);
create function public.create_booking(
  p_request_id uuid, p_vehicle uuid, p_trip_type public.trip_type, p_pickup text, p_drop text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_distance_km int, p_passengers int,
  p_contact_name text, p_contact_phone text, p_contact_email text, p_requirements text,
  p_payment_method public.payment_method, p_passenger_names text[], p_luggage int default null, p_stops text[] default '{}'
) returns table (id uuid, reference text) language sql security definer set search_path = '' as $$
  select * from private.create_booking_core((select auth.uid()), p_request_id, p_vehicle, p_trip_type, p_pickup, p_drop,
    p_starts_at, p_ends_at, p_distance_km, p_passengers, p_contact_name, p_contact_phone, p_contact_email, p_requirements,
    p_payment_method, p_passenger_names, p_luggage, p_stops, null);
$$;

-- The website's server calls this one, with the service role, after measuring the route
-- along real roads itself and checking who is signed in. Never granted to customers.
create function public.create_booking_with_route(
  p_user uuid, p_request_id uuid, p_vehicle uuid, p_trip_type public.trip_type, p_pickup text, p_drop text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_passengers int,
  p_contact_name text, p_contact_phone text, p_contact_email text, p_requirements text,
  p_payment_method public.payment_method, p_passenger_names text[], p_luggage int, p_stops text[], p_route jsonb
) returns table (id uuid, reference text) language plpgsql security definer set search_path = '' as $$
declare v_km int := (p_route ->> 'distance_km')::int;
begin
  if p_route is null or v_km is null or v_km not between 1 and 10000 then raise exception 'INVALID_INPUT'; end if;
  return query select * from private.create_booking_core(p_user, p_request_id, p_vehicle, p_trip_type, p_pickup, p_drop,
    p_starts_at, p_ends_at, v_km, p_passengers, p_contact_name, p_contact_phone, p_contact_email, p_requirements,
    p_payment_method, p_passenger_names, p_luggage, p_stops, p_route);
end $$;

-- A fare estimate for the server, which measured the distance itself.
create function public.quote_trip_for(
  p_user uuid, p_vehicle uuid, p_trip_type public.trip_type, p_starts_at timestamptz, p_ends_at timestamptz, p_distance_km int, p_passengers int
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_end timestamptz;
begin
  v_end := private.validate_trip_for(p_user, p_vehicle, p_trip_type, p_starts_at, p_ends_at, p_distance_km, p_passengers);
  return private.calculate_fare(p_vehicle, p_starts_at, v_end, p_distance_km) || jsonb_build_object('ends_at', v_end);
end $$;

-- ================================================================ the driver's progress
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
end $$;

-- A driver who cannot take a trip hands it back. The vehicle stays reserved.
create function public.driver_decline_trip(p_booking uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if not exists (select 1 from public.booking_assignments a
                 where a.booking_id = p_booking and a.is_active and a.driver_id = private.current_driver()) then
    raise exception 'NOT_FOUND';
  end if;
  select * into b from public.bookings where id = p_booking for update;
  if b.status not in ('driver_assigned', 'driver_accepted') then raise exception 'INVALID_STATUS'; end if;
  update public.booking_assignments set driver_id = null where booking_id = p_booking and is_active;
  perform private.record_status(p_booking, 'vehicle_assigned', left('Driver declined' || coalesce(': ' || nullif(trim(p_reason), ''), ''), 300));
end $$;

create or replace function public.assign_booking(p_booking uuid, p_vehicle uuid, p_driver uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings := private.lock_booking(p_booking);
  v_driver_user uuid;
begin
  if b.status not in ('pending', 'confirmed', 'vehicle_assigned', 'driver_assigned', 'driver_accepted') then raise exception 'INVALID_STATUS'; end if;
  perform private.reserve(b, p_vehicle, p_driver);
  perform private.record_status(p_booking, case when p_driver is null then 'vehicle_assigned' else 'driver_assigned' end::public.booking_status, null);
  if p_driver is not null then
    select user_id into v_driver_user from public.drivers where id = p_driver;
    perform private.notify(v_driver_user, 'trip_assigned', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
  end if;
end $$;

drop function public.driver_trips();
create function public.driver_trips()
returns table (
  id uuid, reference text, status public.booking_status, trip_type public.trip_type, pickup_location text, drop_location text,
  starts_at timestamptz, ends_at timestamptz, passenger_count smallint, contact_name text, contact_phone text,
  requirements text, vehicle_name text, registration_number text, stops text[], luggage_bags smallint
) language sql stable security definer set search_path = '' as $$
  select b.id, b.reference, b.status, b.trip_type, b.pickup_location, b.drop_location, b.starts_at, b.ends_at, b.passenger_count,
    b.contact_name,
    case when b.status in ('driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started') then b.contact_phone end,
    b.requirements, v.name, v.registration_number, b.stops, b.luggage_bags
  from public.booking_assignments a
  join public.bookings b on b.id = a.booking_id
  join public.vehicles v on v.id = a.vehicle_id
  where a.is_active and a.driver_id = private.current_driver()
    and b.status in ('driver_assigned', 'driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started', 'trip_completed')
  order by b.starts_at desc;
$$;

-- What the customer may know about their vehicle and driver, once one is assigned.
drop function public.booking_contact(uuid);
create function public.booking_contact(p_booking uuid)
returns table (vehicle_name text, registration_number text, driver_name text, driver_phone text,
  vehicle_id uuid, category text, has_ac boolean, seats smallint, vehicle_image text, driver_photo_path text)
language sql stable security definer set search_path = '' as $$
  select v.name, v.registration_number, d.full_name,
    case when b.status in ('driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started') then d.phone end,
    v.id, c.name_en, v.has_ac, v.seats,
    (select i.path from public.vehicle_images i where i.vehicle_id = v.id order by i.sort_order, i.created_at limit 1),
    case when d.id is not null then (select p.photo_path from public.driver_profiles p where p.driver_id = d.id) end
  from public.bookings b
  join public.booking_assignments a on a.booking_id = b.id and a.is_active
  join public.vehicles v on v.id = a.vehicle_id
  join public.vehicle_categories c on c.id = v.category_id
  left join public.drivers d on d.id = a.driver_id
  where b.id = p_booking and b.customer_id = (select auth.uid()) and private.current_app_role() is not null
    and b.status in ('vehicle_assigned', 'driver_assigned', 'driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started');
$$;

-- ================================================================ live trip location
create table public.trip_locations (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  driver_id uuid not null references public.drivers (id),
  latitude numeric(9, 6) not null check (latitude between -90 and 90),
  longitude numeric(9, 6) not null check (longitude between -180 and 180),
  accuracy_m numeric(8, 1) check (accuracy_m >= 0),
  heading numeric(5, 1) check (heading >= 0 and heading < 360),
  speed_kmh numeric(6, 1) check (speed_kmh >= 0 and speed_kmh < 400),
  recorded_at timestamptz not null default now()
);
create index trip_locations_booking_idx on public.trip_locations (booking_id, recorded_at desc);
alter table public.trip_locations enable row level security;
grant all on public.trip_locations to service_role;
-- No direct access for anyone else: the functions below decide who sees what.

-- The assigned driver's phone reports where it is. Returns false when too soon after the last report.
create function public.driver_share_location(
  p_booking uuid, p_latitude numeric, p_longitude numeric, p_accuracy numeric default null,
  p_heading numeric default null, p_speed_kmh numeric default null
) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_driver uuid := private.current_driver();
begin
  if v_driver is null or not exists (
    select 1 from public.booking_assignments a join public.bookings b on b.id = a.booking_id
    where a.booking_id = p_booking and a.is_active and a.driver_id = v_driver
      and b.status in ('driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started')) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'INVALID_INPUT';
  end if;
  if exists (select 1 from public.trip_locations where booking_id = p_booking and recorded_at > now() - interval '4 seconds') then
    return false;
  end if;
  insert into public.trip_locations (booking_id, driver_id, latitude, longitude, accuracy_m, heading, speed_kmh)
  values (p_booking, v_driver, round(p_latitude, 6), round(p_longitude, 6),
    case when p_accuracy between 0 and 100000 then round(p_accuracy, 1) end,
    case when p_heading >= 0 and p_heading < 360 then round(p_heading, 1) end,
    case when p_speed_kmh >= 0 and p_speed_kmh < 400 then round(p_speed_kmh, 1) end);
  return true;
end $$;

-- Where the trip is now. The customer sees the vehicle only once the driver is on the way.
create function public.trip_tracking(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  b public.bookings;
  l public.trip_locations;
  v_staff boolean := private.can_manage('kalai-travels');
  v_visible boolean;
begin
  select * into b from public.bookings where id = p_booking;
  if not found or not (v_staff or (b.customer_id = (select auth.uid()) and private.current_app_role() is not null)) then
    raise exception 'NOT_FOUND';
  end if;
  v_visible := v_staff or b.status in ('driver_en_route', 'driver_arrived', 'trip_started');
  if v_visible then
    select * into l from public.trip_locations where booking_id = p_booking order by recorded_at desc limit 1;
  end if;
  return jsonb_build_object(
    'status', b.status, 'starts_at', b.starts_at, 'visible', v_visible,
    'pickup', b.pickup_location, 'drop', b.drop_location,
    'pickup_point', case when b.pickup_lat is not null then jsonb_build_array(b.pickup_lat, b.pickup_lng) end,
    'drop_point', case when b.drop_lat is not null then jsonb_build_array(b.drop_lat, b.drop_lng) end,
    'polyline', b.route_polyline,
    'location', case when l.id is not null then jsonb_build_object(
      'lat', l.latitude, 'lng', l.longitude, 'accuracy', l.accuracy_m, 'heading', l.heading,
      'speed', l.speed_kmh, 'at', l.recorded_at) end);
end $$;

-- ================================================================ online payments
create type public.payment_order_status as enum ('created', 'paid', 'failed');
create type public.refund_status as enum ('requested', 'processing', 'processed', 'failed');

-- One checkout attempt with the payment provider. Written only by the website's server.
create table public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  customer_id uuid not null references public.profiles (id),
  provider text not null default 'razorpay' check (provider = 'razorpay'),
  provider_order_id text not null unique check (length(provider_order_id) <= 64),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status public.payment_order_status not null default 'created',
  provider_payment_id text unique check (length(provider_payment_id) <= 64),
  failure_reason text check (length(failure_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payment_orders_booking_idx on public.payment_orders (booking_id, created_at desc);
create trigger payment_orders_touch before update on public.payment_orders
  for each row execute function private.touch_updated_at();

alter table public.payments add column order_id uuid references public.payment_orders (id);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id),
  booking_id uuid not null references public.bookings (id),
  amount numeric(12, 2) not null check (amount > 0),
  reason text check (length(reason) <= 300),
  status public.refund_status not null default 'requested',
  provider_refund_id text unique check (length(provider_refund_id) <= 64),
  failure_reason text check (length(failure_reason) <= 300),
  requested_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index refunds_booking_idx on public.refunds (booking_id);
create trigger refunds_touch before update on public.refunds
  for each row execute function private.touch_updated_at();

-- Every webhook the provider sends, once. A repeated delivery is recognised and skipped.
create table public.payment_webhook_events (
  event_id text primary key check (length(event_id) <= 100),
  event_type text not null check (length(event_type) <= 60),
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  result text check (length(result) <= 300)
);

alter table public.payment_orders enable row level security;
alter table public.refunds enable row level security;
alter table public.payment_webhook_events enable row level security;
grant all on public.payment_orders, public.refunds, public.payment_webhook_events to service_role;
grant select on public.payment_orders, public.refunds to authenticated;
create policy "owners and travel staff read payment attempts" on public.payment_orders for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.can_manage('kalai-travels')));
create policy "owners and travel staff read refunds" on public.refunds for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
-- payment_webhook_events: service role only.

do $$
declare t text;
begin
  foreach t in array array['payment_orders', 'refunds'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function private.audit()', t);
  end loop;
end $$;

-- Money received minus money given back, and the status that follows from it.
create or replace function private.refresh_payment_status(p_booking uuid) returns void
language sql security definer set search_path = '' as $$
  update public.bookings b set payment_status = (case
      when t.refund_open then 'refund_pending'
      when t.refunded > 0 and t.refunded >= t.received then 'refunded'
      when t.refunded > 0 then 'partially_refunded'
      when t.received = 0 then 'pending'
      when coalesce(b.final_fare, b.estimated_total) is not null and t.received >= coalesce(b.final_fare, b.estimated_total) then 'paid'
      else 'partially_paid' end)::public.payment_status
  from (select
      (select coalesce(sum(amount), 0) from public.payments where booking_id = p_booking) as received,
      (select coalesce(sum(amount), 0) from public.refunds where booking_id = p_booking and status = 'processed') as refunded,
      exists (select 1 from public.refunds where booking_id = p_booking and status in ('requested', 'processing')) as refund_open) t
  where b.id = p_booking;
$$;

-- How much is still to pay online, or null when online payment is not possible yet.
-- The amount must come from a price the customer could not have influenced: one staff
-- set or approved, or one calculated from a route the server measured.
create function private.online_amount_due(b public.bookings) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  v_price numeric := coalesce(b.final_fare, b.estimated_total);
  v_paid numeric;
begin
  if not (select online_payment_enabled from public.company_settings) then return null; end if;
  if b.status in ('cancelled', 'rejected', 'cancellation_requested') then return null; end if;
  if v_price is null then return null; end if;
  if b.final_fare is null and b.route_source <> 'maps' and b.status in ('pending', 'awaiting_payment', 'payment_failed') then
    return null;
  end if;
  select coalesce(sum(amount), 0) into v_paid from public.payments where booking_id = b.id;
  return case when v_price - v_paid > 0 then round(v_price - v_paid, 2) end;
end $$;

-- For the customer's booking page: what has been paid, and what can be paid online now.
create function public.payment_summary(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = p_booking;
  if not found or not (private.can_manage('kalai-travels') or (b.customer_id = (select auth.uid()) and private.current_app_role() is not null)) then
    raise exception 'NOT_FOUND';
  end if;
  return jsonb_build_object(
    'price', coalesce(b.final_fare, b.estimated_total),
    'paid', (select coalesce(sum(amount), 0) from public.payments where booking_id = b.id),
    'refunded', (select coalesce(sum(amount), 0) from public.refunds where booking_id = b.id and status = 'processed'),
    'due_online', private.online_amount_due(b));
end $$;

-- Server only. Records a checkout the server just opened with the provider, for exactly the amount due.
create function public.save_payment_order(p_booking uuid, p_customer uuid, p_order_id text, p_amount numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_id uuid;
begin
  select * into b from public.bookings where id = p_booking and customer_id = p_customer for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if private.online_amount_due(b) is distinct from p_amount then raise exception 'AMOUNT_CHANGED'; end if;
  insert into public.payment_orders (booking_id, customer_id, provider_order_id, amount)
  values (p_booking, p_customer, p_order_id, p_amount) returning id into v_id;
  return v_id;
end $$;

-- Server only, after checking the provider's signature and asking the provider itself.
-- Safe to call again for the same payment: the second call changes nothing.
create function public.record_online_payment(p_order_id text, p_payment_id text, p_amount numeric) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.payment_orders; b public.bookings;
begin
  select * into o from public.payment_orders where provider_order_id = p_order_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.payments where provider_reference = p_payment_id) then return 'already_recorded'; end if;
  if p_amount is distinct from o.amount then raise exception 'AMOUNT_MISMATCH'; end if;
  update public.payment_orders set status = 'paid', provider_payment_id = p_payment_id, failure_reason = null where id = o.id;
  insert into public.payments (booking_id, amount, method, provider_reference, order_id, note)
  values (o.booking_id, o.amount, 'online', p_payment_id, o.id, 'Razorpay');
  perform private.refresh_payment_status(o.booking_id);
  select * into b from public.bookings where id = o.booking_id for update;
  perform private.notify(b.customer_id, 'payment_received', jsonb_build_object('booking_id', b.id, 'reference', b.reference, 'amount', o.amount));
  -- Paid: the booking now waits for staff to confirm it.
  if b.status in ('awaiting_payment', 'payment_failed') then
    perform private.record_status_by(b.id, 'pending', null, b.customer_id);
  end if;
  return 'recorded';
end $$;

-- Server only. A failed attempt; the customer may try again.
create function public.record_payment_failure(p_order_id text, p_payment_id text, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.payment_orders; b public.bookings;
begin
  select * into o from public.payment_orders where provider_order_id = p_order_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if o.status = 'paid' then return 'already_paid'; end if;
  update public.payment_orders set status = 'failed', provider_payment_id = coalesce(p_payment_id, provider_payment_id),
    failure_reason = left(p_reason, 300) where id = o.id;
  select * into b from public.bookings where id = o.booking_id for update;
  perform private.notify(b.customer_id, 'payment_failed', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
  if b.status = 'awaiting_payment' then
    perform private.record_status_by(b.id, 'payment_failed', null, b.customer_id);
  end if;
  return 'recorded';
end $$;

-- Travel staff start a refund. Online refunds are then sent to the provider by the server;
-- cash handed back is recorded as done at once.
create function public.request_refund(p_payment uuid, p_amount numeric, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments;
  v_left numeric;
  v_id uuid;
begin
  if not private.can_manage('kalai-travels') then raise exception 'NOT_ALLOWED'; end if;
  select * into p from public.payments where id = p_payment for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select p.amount - coalesce(sum(amount), 0) into v_left from public.refunds where payment_id = p.id and status <> 'failed';
  if p_amount is null or p_amount <= 0 or round(p_amount, 2) > v_left then raise exception 'REFUND_TOO_LARGE'; end if;
  insert into public.refunds (payment_id, booking_id, amount, reason, status, requested_by)
  values (p.id, p.booking_id, round(p_amount, 2), left(nullif(trim(p_reason), ''), 300),
    (case when p.method = 'cash' then 'processed' else 'requested' end)::public.refund_status, (select auth.uid()))
  returning id into v_id;
  perform private.refresh_payment_status(p.booking_id);
  perform private.notify((select customer_id from public.bookings where id = p.booking_id),
    case when p.method = 'cash' then 'refund_processed' else 'refund_started' end,
    jsonb_build_object('booking_id', p.booking_id, 'reference', (select reference from public.bookings where id = p.booking_id), 'amount', round(p_amount, 2)));
  return jsonb_build_object('id', v_id, 'method', p.method, 'provider_payment_id', p.provider_reference, 'amount', round(p_amount, 2));
end $$;

-- Server only: what the provider said about a refund.
create function public.update_refund(p_refund uuid, p_provider_refund_id text, p_status public.refund_status, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.refunds;
begin
  if p_refund is not null then
    select * into r from public.refunds where id = p_refund for update;
  else
    select * into r from public.refunds where provider_refund_id = p_provider_refund_id for update;
  end if;
  if not found then raise exception 'NOT_FOUND'; end if;
  -- A finished refund never goes back.
  if r.status in ('processed', 'failed') and p_status <> r.status then return; end if;
  update public.refunds set status = p_status, provider_refund_id = coalesce(provider_refund_id, p_provider_refund_id),
    failure_reason = case when p_status = 'failed' then left(p_reason, 300) end where id = r.id;
  perform private.refresh_payment_status(r.booking_id);
  if p_status in ('processed', 'failed') and r.status <> p_status then
    perform private.notify((select customer_id from public.bookings where id = r.booking_id), 'refund_' || p_status,
      jsonb_build_object('booking_id', r.booking_id, 'reference', (select reference from public.bookings where id = r.booking_id), 'amount', r.amount));
  end if;
end $$;

-- ================================================================ cancelling
-- What would happen if the customer cancelled now.
create function public.cancellation_quote(p_booking uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.bookings; s public.company_settings;
begin
  select * into b from public.bookings where id = p_booking and customer_id = (select auth.uid());
  if not found or private.current_app_role() is null then raise exception 'NOT_FOUND'; end if;
  select * into s from public.company_settings;
  if b.status in ('awaiting_payment', 'payment_failed', 'pending') then
    return jsonb_build_object('action', 'cancel', 'fee', 0);
  elsif b.status in ('confirmed', 'vehicle_assigned', 'driver_assigned', 'driver_accepted') and b.starts_at >= now() + make_interval(hours => s.cancellation_cutoff_hours) then
    return jsonb_build_object('action', 'cancel', 'fee', round(coalesce(b.final_fare, b.estimated_total, 0) * s.cancellation_fee_percent / 100, 2));
  elsif b.status in ('confirmed', 'vehicle_assigned', 'driver_assigned', 'driver_accepted', 'driver_en_route', 'driver_arrived') then
    return jsonb_build_object('action', 'request', 'fee', null);
  end if;
  return jsonb_build_object('action', 'none', 'fee', null);
end $$;

-- Customers cancel their own trips up to the cut-off; staff may cancel until the trip ends.
create or replace function public.cancel_booking(p_booking uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_quote jsonb;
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
  update public.booking_assignments set is_active = false where booking_id = p_booking and is_active;
  perform private.record_status(p_booking, 'cancelled', left(nullif(trim(p_reason), ''), 300));
end $$;

-- After the cut-off, the customer asks and staff decide.
create function public.request_cancellation(p_booking uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = p_booking and customer_id = (select auth.uid()) for update;
  if not found or private.current_app_role() is null then raise exception 'NOT_FOUND'; end if;
  if public.cancellation_quote(p_booking) ->> 'action' <> 'request' then raise exception 'INVALID_STATUS'; end if;
  perform private.record_status(p_booking, 'cancellation_requested', left(nullif(trim(p_reason), ''), 300));
end $$;

-- Staff turn a cancellation request down: the booking returns to where it was.
create function public.decline_cancellation(p_booking uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.lock_booking(p_booking); v_previous public.booking_status;
begin
  if b.status <> 'cancellation_requested' then raise exception 'INVALID_STATUS'; end if;
  select status into v_previous from public.booking_status_history
  where booking_id = p_booking and status <> 'cancellation_requested' order by created_at desc, id desc limit 1;
  perform private.record_status(p_booking, coalesce(v_previous, 'confirmed'), left(nullif(trim(p_note), ''), 300));
end $$;

-- ================================================================ permissions for all of the above
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function private.role_of(uuid), private.notification_category(text) to service_role;

grant execute on function private.current_app_role(), private.is_super_admin(), private.is_staff(),
  private.can_manage(text), private.can_manage_drivers(), private.current_driver() to authenticated;
grant execute on function public.vehicle_catalog() to anon, authenticated;
grant execute on function
  public.quote_trip(uuid, public.trip_type, timestamptz, timestamptz, int, int),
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
  public.driver_trips(),
  public.driver_update_trip(uuid, public.booking_status),
  public.driver_decline_trip(uuid, text),
  public.driver_share_location(uuid, numeric, numeric, numeric, numeric, numeric),
  public.driver_update_phone(text),
  public.set_admin_account(uuid, public.app_role, boolean, boolean, text[]),
  public.link_driver_account(uuid, uuid),
  public.set_customer_status(uuid, public.account_status),
  public.admin_report(date, date)
to authenticated;
-- Server only (service role): create_booking_with_route, quote_trip_for, save_payment_order,
-- record_online_payment, record_payment_failure, update_refund, take_rate_limit.
