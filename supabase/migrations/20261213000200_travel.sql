-- Kalai Agency platform, part 2: vehicles, drivers, bookings, payments.

create type public.vehicle_group as enum ('car', 'tempo_traveller', 'minivan', 'bus');
create type public.vehicle_status as enum ('active', 'inactive', 'maintenance');
create type public.pricing_model as enum ('per_km', 'hourly', 'full_day');
create type public.trip_type as enum ('one_way', 'round_trip', 'local_rental', 'outstation', 'multi_day');
create type public.booking_status as enum (
  'pending', 'confirmed', 'vehicle_assigned', 'driver_assigned',
  'trip_started', 'trip_completed', 'cancelled', 'rejected'
);
create type public.payment_method as enum ('pay_later', 'cash', 'online');
create type public.payment_status as enum ('pending', 'partially_paid', 'paid');

-- ---------------------------------------------------------------- vehicles
create table public.vehicle_categories (
  id uuid primary key default gen_random_uuid(),
  vehicle_group public.vehicle_group not null,
  name_en text not null check (length(name_en) between 2 and 80),
  name_ta text check (length(name_ta) <= 120),
  is_active boolean not null default true,
  sort_order int not null default 0,
  unique (vehicle_group, name_en)
);

-- Starting categories. Administrators can rename, hide, or add to them.
insert into public.vehicle_categories (vehicle_group, name_en, name_ta, sort_order) values
  ('car', 'Small Car', 'சிறிய கார்', 1),
  ('car', 'Sedan', 'செடான்', 2),
  ('car', 'SUV', 'எஸ்யூவி', 3),
  ('car', 'MUV', 'எம்யூவி', 4),
  ('car', 'Large Car', 'பெரிய கார்', 5),
  ('tempo_traveller', '9-Seater', '9 இருக்கைகள்', 1),
  ('tempo_traveller', '12-Seater', '12 இருக்கைகள்', 2),
  ('tempo_traveller', '14-Seater', '14 இருக்கைகள்', 3),
  ('tempo_traveller', '17-Seater', '17 இருக்கைகள்', 4),
  ('minivan', 'Minivan', 'மினிவேன்', 1),
  ('bus', 'Mini Bus', 'மினி பேருந்து', 1),
  ('bus', 'Medium Bus', 'நடுத்தரப் பேருந்து', 2),
  ('bus', 'Large Bus', 'பெரிய பேருந்து', 3);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.vehicle_categories (id),
  name text not null check (length(name) between 2 and 80),
  registration_number text unique check (length(registration_number) <= 20),
  seats smallint not null check (seats between 1 and 80),
  luggage_bags smallint check (luggage_bags between 0 and 100),
  has_ac boolean not null default false,
  features text[] not null default '{}',
  description_en text check (length(description_en) <= 1000),
  description_ta text check (length(description_ta) <= 1500),
  status public.vehicle_status not null default 'inactive',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vehicles_category_idx on public.vehicles (category_id);
create trigger vehicles_touch before update on public.vehicles
  for each row execute function private.touch_updated_at();

create table public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  path text not null check (length(path) <= 200),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index vehicle_images_vehicle_idx on public.vehicle_images (vehicle_id, sort_order);

create table public.vehicle_pricing (
  vehicle_id uuid primary key references public.vehicles (id) on delete cascade,
  model public.pricing_model not null,
  rate numeric(10, 2) not null check (rate >= 0),                  -- per km, per hour, or per day
  minimum_charge numeric(10, 2) not null default 0 check (minimum_charge >= 0),
  included_km_per_day int check (included_km_per_day >= 0),        -- per_km: minimum billed; others: free distance
  extra_km_rate numeric(10, 2) check (extra_km_rate >= 0),
  driver_allowance_per_day numeric(10, 2) not null default 0 check (driver_allowance_per_day >= 0),
  night_charge numeric(10, 2) not null default 0 check (night_charge >= 0),
  waiting_rate_per_hour numeric(10, 2) check (waiting_rate_per_hour >= 0),
  toll_charge numeric(10, 2) check (toll_charge >= 0),             -- null: charged at actual cost
  parking_charge numeric(10, 2) check (parking_charge >= 0),       -- null: charged at actual cost
  extra_fees jsonb not null default '[]' check (jsonb_typeof(extra_fees) = 'array'), -- [{"label": text, "amount": number}]
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger vehicle_pricing_touch before update on public.vehicle_pricing
  for each row execute function private.touch_updated_at();

-- Periods when a vehicle cannot be booked, such as servicing.
create table public.vehicle_availability (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  period tstzrange not null check (not isempty(period) and not lower_inf(period) and not upper_inf(period)),
  reason text check (length(reason) <= 200),
  created_at timestamptz not null default now(),
  exclude using gist (vehicle_id with =, period with &&)
);

-- ---------------------------------------------------------------- drivers
create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles (id) on delete set null,
  full_name text not null check (length(full_name) between 2 and 80),
  phone text not null check (phone ~ '^\+?[0-9 ().-]{7,24}$'),
  email text check (length(email) <= 254),
  default_vehicle_id uuid references public.vehicles (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger drivers_touch before update on public.drivers
  for each row execute function private.touch_updated_at();

-- Identity details, readable only by people who manage drivers.
create table public.driver_profiles (
  driver_id uuid primary key references public.drivers (id) on delete cascade,
  licence_number text check (length(licence_number) <= 40),
  licence_expiry date,
  address text check (length(address) <= 300),
  photo_path text check (length(photo_path) <= 200),
  document_paths text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create trigger driver_profiles_touch before update on public.driver_profiles
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- bookings
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_id uuid not null references public.profiles (id),
  vehicle_id uuid not null references public.vehicles (id), -- the vehicle the customer asked for
  vehicle_name text not null,
  trip_type public.trip_type not null,
  pickup_location text not null check (length(pickup_location) between 3 and 200),
  drop_location text not null check (length(drop_location) between 3 and 200),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  distance_km int check (distance_km between 1 and 10000),
  passenger_count smallint not null check (passenger_count between 1 and 80),
  contact_name text not null check (length(contact_name) between 2 and 80),
  contact_phone text not null check (contact_phone ~ '^\+?[0-9 ().-]{7,24}$'),
  contact_email text not null check (length(contact_email) between 5 and 254),
  requirements text check (length(requirements) <= 1000),
  status public.booking_status not null default 'pending',
  status_note text check (length(status_note) <= 300),
  estimate jsonb not null,
  estimated_total numeric(12, 2),     -- null: needs a manual quotation
  final_fare numeric(12, 2) check (final_fare >= 0),
  payment_method public.payment_method not null default 'pay_later',
  payment_status public.payment_status not null default 'pending',
  request_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (customer_id, request_id)
);
create index bookings_customer_idx on public.bookings (customer_id, created_at desc);
create index bookings_status_idx on public.bookings (status, starts_at);
create index bookings_vehicle_idx on public.bookings (vehicle_id, starts_at);
create trigger bookings_touch before update on public.bookings
  for each row execute function private.touch_updated_at();

create table public.booking_passengers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  full_name text not null check (length(full_name) between 2 and 80)
);
create index booking_passengers_booking_idx on public.booking_passengers (booking_id);

-- Which vehicle and driver are reserved for a booking, and for how long. The two
-- exclusion constraints make overlapping reservations impossible, even in a race.
create table public.booking_assignments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  vehicle_id uuid not null references public.vehicles (id),
  driver_id uuid references public.drivers (id),
  period tstzrange not null check (not isempty(period)),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint vehicle_not_double_booked exclude using gist (vehicle_id with =, period with &&) where (is_active),
  constraint driver_not_double_booked exclude using gist (driver_id with =, period with &&) where (is_active and driver_id is not null)
);
create unique index booking_assignments_active_idx on public.booking_assignments (booking_id) where is_active;
create index booking_assignments_driver_idx on public.booking_assignments (driver_id);

-- Keeps reservations and maintenance periods from overlapping each other. Locking the
-- vehicle first means the two checks cannot pass at the same moment.
create function private.check_vehicle_free() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.vehicles where id = new.vehicle_id for update;
  if tg_table_name = 'vehicle_availability' then
    if exists (select 1 from public.booking_assignments a
               where a.vehicle_id = new.vehicle_id and a.is_active and a.period && new.period) then
      raise exception 'VEHICLE_HAS_BOOKING';
    end if;
  else
    if new.is_active and exists (select 1 from public.vehicle_availability v
               where v.vehicle_id = new.vehicle_id and v.period && new.period) then
      raise exception 'VEHICLE_UNAVAILABLE';
    end if;
  end if;
  return new;
end $$;
create trigger vehicle_availability_free before insert or update on public.vehicle_availability
  for each row execute function private.check_vehicle_free();
create trigger booking_assignments_free before insert or update on public.booking_assignments
  for each row execute function private.check_vehicle_free();

create table public.booking_status_history (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  status public.booking_status not null,
  note text,
  changed_by uuid,
  created_at timestamptz not null default now()
);
create index booking_status_history_booking_idx on public.booking_status_history (booking_id, created_at);

-- Money actually received. Nothing here is ever written by a customer.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  amount numeric(12, 2) not null check (amount > 0),
  method public.payment_method not null check (method <> 'pay_later'),
  provider_reference text unique check (length(provider_reference) <= 120),
  note text check (length(note) <= 200),
  recorded_by uuid,
  created_at timestamptz not null default now()
);
create index payments_booking_idx on public.payments (booking_id);

do $$
declare t text;
begin
  foreach t in array array['vehicle_categories', 'vehicles', 'vehicle_images', 'vehicle_pricing', 'vehicle_availability',
                           'drivers', 'driver_profiles', 'bookings', 'booking_assignments', 'payments'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I
                    for each row execute function private.audit()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- fare estimate
-- The only place fares are calculated. Days are calendar days, nights are 10 pm to 5 am,
-- both in local time. Returns {"status": "estimated" | "manual", "lines": [...], "total": n}.
create function private.calculate_fare(p_vehicle uuid, p_start timestamptz, p_end timestamptz, p_distance int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c public.vehicle_pricing;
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
  v_total numeric;
begin
  select * into c from public.vehicle_pricing where vehicle_id = p_vehicle and is_active;
  if not found or (c.model = 'per_km' and p_distance is null) then
    return jsonb_build_object('status', 'manual', 'lines', '[]'::jsonb, 'total', null, 'days', v_days, 'hours', v_hours);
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

  select sum((l ->> 'amount')::numeric) into v_total from jsonb_array_elements(v_lines) l;
  return jsonb_build_object(
    'status', 'estimated', 'lines', v_lines, 'total', round(v_total, 2), 'days', v_days, 'hours', v_hours,
    'toll_at_actual', c.toll_charge is null, 'parking_at_actual', c.parking_charge is null,
    'waiting_rate', c.waiting_rate_per_hour);
end $$;

create function private.vehicle_is_free(p_vehicle uuid, p_period tstzrange) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.booking_assignments where vehicle_id = p_vehicle and is_active and period && p_period)
     and not exists (select 1 from public.vehicle_availability where vehicle_id = p_vehicle and period && p_period);
$$;

-- A one-way trip has no return time, so reserve enough time to drive there.
create function private.trip_end(p_type public.trip_type, p_start timestamptz, p_end timestamptz, p_distance int)
returns timestamptz language sql immutable set search_path = '' as $$
  select case when p_type = 'one_way'
    then p_start + make_interval(hours => coalesce(ceil(p_distance / 40.0)::int + 2, 12))
    else p_end end;
$$;

-- ---------------------------------------------------------------- public catalogue
-- Vehicles customers may see. Registration numbers are left out on purpose.
create function public.vehicle_catalog()
returns table (
  id uuid, name text, vehicle_group public.vehicle_group, category_en text, category_ta text,
  seats smallint, luggage_bags smallint, has_ac boolean, features text[],
  description_en text, description_ta text, images text[],
  pricing_model public.pricing_model, rate numeric
) language sql stable security definer set search_path = '' as $$
  select v.id, v.name, c.vehicle_group, c.name_en, c.name_ta, v.seats, v.luggage_bags, v.has_ac, v.features,
    v.description_en, v.description_ta,
    coalesce((select array_agg(i.path order by i.sort_order, i.created_at) from public.vehicle_images i where i.vehicle_id = v.id), '{}'),
    p.model, p.rate
  from public.vehicles v
  join public.vehicle_categories c on c.id = v.category_id and c.is_active
  left join public.vehicle_pricing p on p.vehicle_id = v.id and p.is_active
  where v.status = 'active'
  order by c.vehicle_group, c.sort_order, v.name;
$$;

-- ---------------------------------------------------------------- customer actions
create function private.validate_trip(
  p_vehicle uuid, p_type public.trip_type, p_start timestamptz, p_end timestamptz, p_distance int, p_passengers int
) returns timestamptz language plpgsql stable security definer set search_path = '' as $$
declare
  v public.vehicles;
  v_notice int;
  v_end timestamptz := private.trip_end(p_type, p_start, p_end, p_distance);
begin
  if private.current_app_role() is null then raise exception 'NOT_ALLOWED'; end if;
  select minimum_notice_hours into v_notice from public.company_settings;
  select * into v from public.vehicles where id = p_vehicle and status = 'active';
  if not found then raise exception 'VEHICLE_UNAVAILABLE'; end if;
  if p_start is null or v_end is null or v_end <= p_start or v_end > p_start + interval '60 days' then raise exception 'INVALID_DATES'; end if;
  if p_start < now() + make_interval(hours => v_notice) then raise exception 'TOO_SOON'; end if;
  if p_start > now() + interval '1 year' then raise exception 'INVALID_DATES'; end if;
  if p_passengers is null or p_passengers < 1 then raise exception 'INVALID_INPUT'; end if;
  if p_passengers > v.seats then raise exception 'NOT_ENOUGH_SEATS'; end if;
  if not private.vehicle_is_free(p_vehicle, tstzrange(p_start, v_end)) then raise exception 'VEHICLE_UNAVAILABLE'; end if;
  return v_end;
end $$;

create function public.quote_trip(
  p_vehicle uuid, p_trip_type public.trip_type, p_starts_at timestamptz, p_ends_at timestamptz, p_distance_km int, p_passengers int
) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_end timestamptz;
begin
  v_end := private.validate_trip(p_vehicle, p_trip_type, p_starts_at, p_ends_at, p_distance_km, p_passengers);
  return private.calculate_fare(p_vehicle, p_starts_at, v_end, p_distance_km) || jsonb_build_object('ends_at', v_end);
end $$;

create function private.record_status(p_booking uuid, p_status public.booking_status, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  update public.bookings set status = p_status, status_note = p_note where id = p_booking returning * into b;
  insert into public.booking_status_history (booking_id, status, note, changed_by)
  values (p_booking, p_status, p_note, (select auth.uid()));
  perform private.notify(b.customer_id, 'booking_' || p_status, jsonb_build_object('booking_id', b.id, 'reference', b.reference));
end $$;

create function public.create_booking(
  p_request_id uuid, p_vehicle uuid, p_trip_type public.trip_type, p_pickup text, p_drop text,
  p_starts_at timestamptz, p_ends_at timestamptz, p_distance_km int, p_passengers int,
  p_contact_name text, p_contact_phone text, p_contact_email text, p_requirements text,
  p_payment_method public.payment_method, p_passenger_names text[]
) returns table (id uuid, reference text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_user uuid := (select auth.uid());
  v_end timestamptz;
  v_fare jsonb;
  v_id uuid;
  v_reference text;
begin
  if v_user is null or private.current_app_role() is null then raise exception 'NOT_ALLOWED'; end if;
  -- One request at a time per customer, so limits and retries are counted correctly.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 1));

  -- A retried request returns the booking it already created.
  return query select b.id, b.reference from public.bookings b where b.customer_id = v_user and b.request_id = p_request_id;
  if found then return; end if;

  if (select count(*) from public.bookings b where b.customer_id = v_user and b.status = 'pending') >= 5
     or (select count(*) from public.bookings b where b.customer_id = v_user and b.created_at > now() - interval '1 day') >= 10 then
    raise exception 'TOO_MANY_BOOKINGS';
  end if;
  if p_payment_method = 'online' or (p_payment_method = 'cash' and not (select cash_payment_enabled from public.company_settings)) then
    raise exception 'PAYMENT_METHOD_UNAVAILABLE';
  end if;

  perform 1 from public.vehicles v where v.id = p_vehicle for update;
  v_end := private.validate_trip(p_vehicle, p_trip_type, p_starts_at, p_ends_at, p_distance_km, p_passengers);
  if exists (select 1 from public.bookings b where b.customer_id = v_user and b.vehicle_id = p_vehicle
             and b.status not in ('cancelled', 'rejected', 'trip_completed')
             and tstzrange(b.starts_at, b.ends_at) && tstzrange(p_starts_at, v_end)) then
    raise exception 'DUPLICATE_BOOKING';
  end if;

  v_fare := private.calculate_fare(p_vehicle, p_starts_at, v_end, p_distance_km);
  loop
    v_reference := 'KT-' || to_char(now() at time zone 'Asia/Kolkata', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.bookings b where b.reference = v_reference);
  end loop;

  insert into public.bookings (reference, customer_id, vehicle_id, vehicle_name, trip_type, pickup_location, drop_location,
    starts_at, ends_at, distance_km, passenger_count, contact_name, contact_phone, contact_email, requirements,
    estimate, estimated_total, payment_method, request_id)
  values (v_reference, v_user, p_vehicle, (select v.name from public.vehicles v where v.id = p_vehicle), p_trip_type,
    trim(p_pickup), trim(p_drop), p_starts_at, v_end, p_distance_km, p_passengers, trim(p_contact_name), trim(p_contact_phone),
    lower(trim(p_contact_email)), nullif(trim(p_requirements), ''), v_fare, (v_fare ->> 'total')::numeric,
    coalesce(p_payment_method, 'pay_later'), p_request_id)
  returning bookings.id into v_id;

  insert into public.booking_passengers (booking_id, full_name)
  select v_id, trim(n) from unnest(coalesce(p_passenger_names, '{}')) with ordinality as t(n, i)
  where length(trim(n)) between 2 and 80 and i <= p_passengers;

  perform private.record_status(v_id, 'pending', null);
  return query select v_id, v_reference;
end $$;

-- Customers may cancel their own trips up to the cut-off; staff may cancel until the trip ends.
create function public.cancel_booking(p_booking uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings; v_cutoff int;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if private.can_manage('kalai-travels') then
    if b.status in ('trip_completed', 'cancelled', 'rejected') then raise exception 'INVALID_STATUS'; end if;
  elsif b.customer_id = (select auth.uid()) and private.current_app_role() is not null then
    if b.status not in ('pending', 'confirmed', 'vehicle_assigned', 'driver_assigned') then raise exception 'INVALID_STATUS'; end if;
    select cancellation_cutoff_hours into v_cutoff from public.company_settings;
    if b.status <> 'pending' and b.starts_at < now() + make_interval(hours => v_cutoff) then raise exception 'TOO_LATE_TO_CANCEL'; end if;
  else
    raise exception 'NOT_FOUND';
  end if;
  update public.booking_assignments set is_active = false where booking_id = p_booking and is_active;
  perform private.record_status(p_booking, 'cancelled', left(nullif(trim(p_reason), ''), 300));
end $$;

-- Vehicle and driver contact details, shown to the customer only while the trip is current.
create function public.booking_contact(p_booking uuid)
returns table (vehicle_name text, registration_number text, driver_name text, driver_phone text)
language sql stable security definer set search_path = '' as $$
  select v.name, v.registration_number, d.full_name, d.phone
  from public.bookings b
  join public.booking_assignments a on a.booking_id = b.id and a.is_active
  join public.vehicles v on v.id = a.vehicle_id
  left join public.drivers d on d.id = a.driver_id
  where b.id = p_booking and b.customer_id = (select auth.uid()) and private.current_app_role() is not null
    and b.status in ('vehicle_assigned', 'driver_assigned', 'trip_started');
$$;

-- ---------------------------------------------------------------- staff actions
create function private.lock_booking(p_booking uuid) returns public.bookings
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if not private.can_manage('kalai-travels') then raise exception 'NOT_ALLOWED'; end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  return b;
end $$;

-- Reserves a vehicle and optionally a driver. The table constraints reject any overlap.
create function private.reserve(b public.bookings, p_vehicle uuid, p_driver uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.vehicles where id = p_vehicle and status = 'active' and seats >= b.passenger_count) then
    raise exception 'VEHICLE_UNSUITABLE';
  end if;
  if p_driver is not null and not exists (
    select 1 from public.drivers d left join public.driver_profiles p on p.driver_id = d.id
    where d.id = p_driver and d.is_active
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

create function public.confirm_booking(p_booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.lock_booking(p_booking);
begin
  if b.status <> 'pending' then raise exception 'INVALID_STATUS'; end if;
  perform private.reserve(b, b.vehicle_id, null);
  perform private.record_status(p_booking, 'confirmed', null);
end $$;

create function public.reject_booking(p_booking uuid, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.lock_booking(p_booking);
begin
  if b.status <> 'pending' then raise exception 'INVALID_STATUS'; end if;
  perform private.record_status(p_booking, 'rejected', left(nullif(trim(p_reason), ''), 300));
end $$;

create function public.assign_booking(p_booking uuid, p_vehicle uuid, p_driver uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings := private.lock_booking(p_booking);
  v_driver_user uuid;
begin
  if b.status not in ('pending', 'confirmed', 'vehicle_assigned', 'driver_assigned') then raise exception 'INVALID_STATUS'; end if;
  perform private.reserve(b, p_vehicle, p_driver);
  perform private.record_status(p_booking, case when p_driver is null then 'vehicle_assigned' else 'driver_assigned' end::public.booking_status, null);
  if p_driver is not null then
    select user_id into v_driver_user from public.drivers where id = p_driver;
    perform private.notify(v_driver_user, 'trip_assigned', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
  end if;
end $$;

create function private.move_trip(b public.bookings, p_status public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not ((b.status = 'driver_assigned' and p_status = 'trip_started') or (b.status = 'trip_started' and p_status = 'trip_completed')) then
    raise exception 'INVALID_STATUS';
  end if;
  if p_status = 'trip_started' and now() < b.starts_at - interval '12 hours' then raise exception 'TOO_EARLY'; end if;
  if p_status = 'trip_completed' then
    -- Finishing early frees the vehicle and driver for other trips.
    update public.booking_assignments set period = tstzrange(lower(period), greatest(least(upper(period), now()), lower(period) + interval '1 minute'))
    where booking_id = b.id and is_active;
  end if;
  perform private.record_status(b.id, p_status, null);
end $$;

create function public.set_trip_status(p_booking uuid, p_status public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.move_trip(private.lock_booking(p_booking), p_status);
end $$;

create function private.refresh_payment_status(p_booking uuid) returns void
language sql security definer set search_path = '' as $$
  update public.bookings b set payment_status = (case
      when t.paid = 0 then 'pending'
      when b.final_fare is not null and t.paid >= b.final_fare then 'paid'
      else 'partially_paid' end)::public.payment_status
  from (select coalesce(sum(amount), 0) as paid from public.payments where booking_id = p_booking) t
  where b.id = p_booking;
$$;

create function public.set_final_fare(p_booking uuid, p_amount numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.lock_booking(p_booking);
begin
  if b.status in ('cancelled', 'rejected') then raise exception 'INVALID_STATUS'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 10000000 then raise exception 'INVALID_INPUT'; end if;
  update public.bookings set final_fare = round(p_amount, 2) where id = p_booking;
  perform private.refresh_payment_status(p_booking);
  perform private.notify(b.customer_id, 'booking_fare_set', jsonb_build_object('booking_id', b.id, 'reference', b.reference));
end $$;

-- Staff record cash they have received. Online payments will be recorded by the payment
-- provider's verified webhook, using the service role, once a provider is connected.
create function public.record_cash_payment(p_booking uuid, p_amount numeric, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings := private.lock_booking(p_booking);
begin
  if b.status in ('pending', 'rejected') then raise exception 'INVALID_STATUS'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 then raise exception 'INVALID_INPUT'; end if;
  insert into public.payments (booking_id, amount, method, note, recorded_by)
  values (p_booking, round(p_amount, 2), 'cash', left(nullif(trim(p_note), ''), 200), (select auth.uid()));
  perform private.refresh_payment_status(p_booking);
end $$;

-- ---------------------------------------------------------------- driver actions
create function private.current_driver() returns uuid
language sql stable security definer set search_path = '' as $$
  select d.id from public.drivers d
  where d.user_id = (select auth.uid()) and d.is_active and private.current_app_role() = 'DRIVER';
$$;

-- A driver's own trips, with only what the job needs. No fares, emails, or past phone numbers.
create function public.driver_trips()
returns table (
  id uuid, reference text, status public.booking_status, trip_type public.trip_type, pickup_location text, drop_location text,
  starts_at timestamptz, ends_at timestamptz, passenger_count smallint, contact_name text, contact_phone text,
  requirements text, vehicle_name text, registration_number text
) language sql stable security definer set search_path = '' as $$
  select b.id, b.reference, b.status, b.trip_type, b.pickup_location, b.drop_location, b.starts_at, b.ends_at, b.passenger_count,
    b.contact_name, case when b.status in ('driver_assigned', 'trip_started') then b.contact_phone end,
    b.requirements, v.name, v.registration_number
  from public.booking_assignments a
  join public.bookings b on b.id = a.booking_id
  join public.vehicles v on v.id = a.vehicle_id
  where a.is_active and a.driver_id = private.current_driver()
    and b.status in ('driver_assigned', 'trip_started', 'trip_completed')
  order by b.starts_at desc;
$$;

create function public.driver_update_trip(p_booking uuid, p_status public.booking_status) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.bookings;
begin
  if not exists (select 1 from public.booking_assignments a
                 where a.booking_id = p_booking and a.is_active and a.driver_id = private.current_driver()) then
    raise exception 'NOT_FOUND';
  end if;
  select * into b from public.bookings where id = p_booking for update;
  perform private.move_trip(b, p_status);
end $$;

create function public.driver_update_phone(p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.current_driver() is null then raise exception 'NOT_ALLOWED'; end if;
  if p_phone !~ '^\+?[0-9 ().-]{7,24}$' then raise exception 'INVALID_INPUT'; end if;
  update public.drivers set phone = p_phone where id = private.current_driver();
end $$;

-- ---------------------------------------------------------------- roles and accounts
create function public.set_admin_account(
  p_user uuid, p_role public.app_role, p_is_active boolean, p_can_manage_drivers boolean, p_businesses text[]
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
    insert into public.admin_profiles (user_id, is_active, can_manage_drivers, business_slugs)
    values (p_user, p_is_active, p_can_manage_drivers, coalesce(p_businesses, '{}'))
    on conflict (user_id) do update set is_active = excluded.is_active,
      can_manage_drivers = excluded.can_manage_drivers, business_slugs = excluded.business_slugs;
  end if;
end $$;

-- Gives a driver record its sign-in account. Staff accounts can never be converted.
create function public.link_driver_account(p_driver uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_manage_drivers() then raise exception 'NOT_ALLOWED'; end if;
  if (select role from public.user_roles where user_id = p_user) is distinct from 'CUSTOMER' then raise exception 'ACCOUNT_IN_USE'; end if;
  update public.drivers set user_id = p_user where id = p_driver and user_id is null;
  if not found then raise exception 'ACCOUNT_IN_USE'; end if;
  update public.user_roles set role = 'DRIVER', updated_at = now() where user_id = p_user;
end $$;

create function public.set_customer_status(p_user uuid, p_status public.account_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'NOT_ALLOWED'; end if;
  if (select role from public.user_roles where user_id = p_user) is distinct from 'CUSTOMER' then raise exception 'NOT_ALLOWED'; end if;
  update public.profiles set status = p_status where id = p_user;
end $$;

-- Run once from the Supabase SQL editor to create the first super admin:
--   select private.make_first_super_admin('person@example.com');
create function private.make_first_super_admin(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if exists (select 1 from public.user_roles where role = 'SUPER_ADMIN') then
    raise exception 'A super admin already exists. Use Admin Management in the admin site.';
  end if;
  select id into v_user from auth.users where lower(email) = lower(p_email) and email_confirmed_at is not null;
  if v_user is null then raise exception 'No confirmed account uses that email. Register and confirm it first.'; end if;
  update public.user_roles set role = 'SUPER_ADMIN', updated_at = now() where user_id = v_user;
  insert into public.admin_profiles (user_id, can_manage_drivers, business_slugs)
  values (v_user, true, (select array_agg(slug) from public.businesses)) on conflict (user_id) do nothing;
  return 'Super admin created.';
end $$;

-- ---------------------------------------------------------------- reporting
create function public.admin_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Asia/Kolkata';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'Asia/Kolkata';
  v_travel boolean := private.can_manage('kalai-travels');
begin
  if not private.is_staff() then raise exception 'NOT_ALLOWED'; end if;
  if p_to < p_from or p_to - p_from > 366 then raise exception 'INVALID_DATES'; end if;
  return jsonb_build_object(
    'bookings_by_status', case when v_travel then (select coalesce(jsonb_object_agg(status, n), '{}') from
      (select status, count(*) n from public.bookings where created_at >= v_from and created_at < v_to group by status) s) end,
    'payments_received', case when v_travel then (select coalesce(sum(amount), 0) from public.payments where created_at >= v_from and created_at < v_to) end,
    'top_vehicles', case when v_travel then (select coalesce(jsonb_agg(t), '[]') from
      (select v.name, count(*) trips from public.booking_assignments a join public.vehicles v on v.id = a.vehicle_id
       join public.bookings b on b.id = a.booking_id
       where a.is_active and b.status = 'trip_completed' and b.starts_at >= v_from and b.starts_at < v_to
       group by v.id order by trips desc, v.name limit 5) t) end,
    'enquiries_by_business', (select coalesce(jsonb_object_agg(coalesce(business_slug, 'general'), n), '{}') from
      (select business_slug, count(*) n from public.customer_enquiries
       where created_at >= v_from and created_at < v_to and (business_slug is null or private.can_manage(business_slug))
       group by business_slug) e),
    'new_customers', (select count(*) from public.profiles p join public.user_roles r on r.user_id = p.id
      where r.role = 'CUSTOMER' and p.created_at >= v_from and p.created_at < v_to)
  );
end $$;
