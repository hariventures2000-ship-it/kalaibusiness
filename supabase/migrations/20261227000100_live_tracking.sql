-- Kalai Agency platform, part 11: live driver tracking.
-- Drivers go on duty (recording their consent) from one registered device, and that device
-- sends batches of real GPS readings. The database checks every reading: it must come from the
-- driver's current device during an open duty session, be newer than the last one, and be a
-- valid position. Duplicates and replays are dropped, and stationary repeats only refresh the
-- latest position instead of filling the history.
--
-- The owner sees every on-duty driver on a live map with computed alerts. A customer sees the
-- driver only for their own booking, from a configurable time before pickup (30 minutes by
-- default) until the trip ends, and never an out-of-date position presented as live.
--
-- Prepared, but deliberately not connected: dedicated vehicle GPS trackers. Every reading
-- names its source, each vehicle names the source the map should trust, and a server-only
-- function can accept tracker readings once a real device and its API are set up.
--
-- Existing data is kept: trip_locations becomes driver_location_updates, with its rows.

-- ================================================================ types
create type public.location_source as enum ('phone_gps', 'vehicle_tracker', 'other');
create type public.tracking_source as enum ('phone_gps', 'vehicle_tracker');

-- ================================================================ settings
-- Exactly one row, managed by the owner. Drivers and customers get only what they need, through functions.
create table public.tracking_settings (
  id boolean primary key default true check (id),
  tracking_enabled boolean not null default true,
  active_trip_interval_seconds int not null default 10 check (active_trip_interval_seconds between 5 and 60),
  duty_interval_seconds int not null default 45 check (duty_interval_seconds between 15 and 300),
  min_move_metres int not null default 20 check (min_move_metres between 0 and 500),
  customer_visibility_minutes int not null default 30 check (customer_visibility_minutes between 0 and 240),
  fresh_seconds int not null default 60 check (fresh_seconds between 15 and 600),
  stale_seconds int not null default 300 check (stale_seconds between 60 and 3600),
  offline_seconds int not null default 900 check (offline_seconds between 120 and 86400),
  accept_alert_minutes int not null default 30 check (accept_alert_minutes between 5 and 1440),
  arrival_radius_metres int not null default 300 check (arrival_radius_metres between 50 and 5000),
  retention_days int not null default 90 check (retention_days between 7 and 730),
  updated_at timestamptz not null default now(),
  constraint tracking_thresholds_in_order check (fresh_seconds < stale_seconds and stale_seconds < offline_seconds)
);
insert into public.tracking_settings (active_trip_interval_seconds)
select least(60, greatest(5, coalesce((select location_interval_seconds from public.company_settings limit 1), 10)));
create trigger tracking_settings_touch before update on public.tracking_settings
  for each row execute function private.touch_updated_at();

create function private.tracking_settings() returns public.tracking_settings
language sql stable security definer set search_path = '' as $$ select * from public.tracking_settings limit 1 $$;

-- ================================================================ devices and duty
-- The phones a driver has tracked from. Only one is active: going on duty from a new phone retires the old one,
-- so a lost or replaced phone can no longer send positions.
create table public.driver_devices (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers (id) on delete cascade,
  device_identifier text not null check (device_identifier ~ '^[A-Za-z0-9-]{16,64}$'),
  platform text not null check (platform in ('web', 'android', 'ios')),
  device_name text check (length(device_name) <= 80),
  app_version text check (length(app_version) <= 40),
  registered_at timestamptz not null default now(),
  last_seen_at timestamptz,
  active boolean not null default true,
  revoked_at timestamptz,
  unique (driver_id, device_identifier),
  check (active = (revoked_at is null))
);
create unique index driver_devices_one_active on public.driver_devices (driver_id) where active;

-- A period of work. Positions are accepted only while one is open. Consent is recorded each time.
create table public.driver_duty_sessions (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers (id) on delete cascade,
  device_id uuid references public.driver_devices (id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status text not null default 'on_duty' check (status in ('on_duty', 'ended')),
  end_reason text check (end_reason in ('driver', 'owner', 'expired', 'suspended')),
  tracking_consent_at timestamptz not null default now(),
  check ((status = 'ended') = (ended_at is not null))
);
create unique index driver_duty_sessions_one_open on public.driver_duty_sessions (driver_id) where status = 'on_duty';
create index driver_duty_sessions_driver_idx on public.driver_duty_sessions (driver_id, started_at desc);

-- ================================================================ vehicles and trackers
alter table public.vehicles add column tracking_source public.tracking_source not null default 'phone_gps';

-- A dedicated GPS unit fitted to a vehicle. Nothing sends data for it until a real integration is built.
create table public.vehicle_tracking_devices (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  provider text not null check (length(provider) between 2 and 60),
  device_model text check (length(device_model) <= 80),
  device_identifier text not null unique check (length(device_identifier) between 4 and 64),
  status text not null default 'inactive' check (status in ('inactive', 'active', 'retired')),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index vehicle_tracking_devices_one_active on public.vehicle_tracking_devices (vehicle_id) where status = 'active';
create trigger vehicle_tracking_devices_touch before update on public.vehicle_tracking_devices
  for each row execute function private.touch_updated_at();

-- A vehicle can trust its tracker only once an active tracker is registered for it.
create function private.check_tracking_source() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tracking_source = 'vehicle_tracker' and not exists (
    select 1 from public.vehicle_tracking_devices where vehicle_id = new.id and status = 'active') then
    raise exception 'NO_ACTIVE_TRACKER';
  end if;
  return new;
end $$;
create trigger vehicles_tracking_source before insert or update of tracking_source on public.vehicles
  for each row execute function private.check_tracking_source();

-- ================================================================ positions
-- The history: every accepted reading, with its source, kept for the configured number of days.
alter table public.trip_locations rename to driver_location_updates;
alter index public.trip_locations_booking_idx rename to driver_location_updates_booking_idx;
alter table public.driver_location_updates
  alter column booking_id drop not null,
  alter column driver_id drop not null,
  add column session_id uuid references public.driver_duty_sessions (id) on delete set null,
  add column vehicle_id uuid references public.vehicles (id) on delete set null,
  add column device_id uuid references public.driver_devices (id) on delete set null,
  add column altitude_m numeric(7, 1) check (altitude_m between -500 and 9000),
  add column source public.location_source not null default 'phone_gps',
  add column received_at timestamptz not null default now(),
  add constraint driver_location_updates_who check (driver_id is not null or vehicle_id is not null);
create index driver_location_updates_driver_idx on public.driver_location_updates (driver_id, recorded_at desc);
create index driver_location_updates_recorded_idx on public.driver_location_updates (recorded_at);

-- The newest position per driver, so the live map never scans the history.
create table public.driver_latest_locations (
  driver_id uuid primary key references public.drivers (id) on delete cascade,
  session_id uuid references public.driver_duty_sessions (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  latitude numeric(9, 6) not null check (latitude between -90 and 90),
  longitude numeric(9, 6) not null check (longitude between -180 and 180),
  accuracy_m numeric(8, 1) check (accuracy_m >= 0),
  heading numeric(5, 1) check (heading >= 0 and heading < 360),
  speed_kmh numeric(6, 1) check (speed_kmh >= 0 and speed_kmh < 400),
  altitude_m numeric(7, 1),
  source public.location_source not null,
  recorded_at timestamptz not null,
  received_at timestamptz not null default now()
);

-- ================================================================ customer override and access records
alter table public.bookings
  add column tracking_override_at timestamptz,
  add column tracking_override_by uuid references public.profiles (id) on delete set null;

-- Who looked at location data, and when the owner changed what customers can see.
create table public.tracking_access_log (
  id bigint generated always as identity primary key,
  viewer_id uuid references public.profiles (id) on delete set null,
  action text not null check (action in ('view_trail', 'customer_view', 'override_on', 'override_off')),
  driver_id uuid references public.drivers (id) on delete set null,
  booking_id uuid references public.bookings (id) on delete set null,
  created_at timestamptz not null default now()
);
create index tracking_access_log_created_idx on public.tracking_access_log (created_at desc);
create index tracking_access_log_viewer_idx on public.tracking_access_log (viewer_id, booking_id, created_at desc);

-- ================================================================ helpers
-- Distance along the earth's surface, in metres.
create function private.distance_m(p_lat1 numeric, p_lng1 numeric, p_lat2 numeric, p_lng2 numeric) returns double precision
language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians((p_lat2 - p_lat1)::double precision) / 2), 2)
    + cos(radians(p_lat1::double precision)) * cos(radians(p_lat2::double precision))
      * power(sin(radians((p_lng2 - p_lng1)::double precision) / 2), 2)));
$$;

-- The trip a driver is working on now: one under way first, otherwise the next accepted one.
create function private.driver_live_trip(p_driver uuid, out booking_id uuid, out vehicle_id uuid, out status public.booking_status)
language sql stable security definer set search_path = '' as $$
  select b.id, a.vehicle_id, b.status
  from public.booking_assignments a join public.bookings b on b.id = a.booking_id
  where a.is_active and a.driver_id = p_driver
    and b.status in ('driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started')
  order by case b.status when 'trip_started' then 0 when 'driver_arrived' then 1 when 'driver_en_route' then 2 else 3 end, b.starts_at
  limit 1;
$$;

-- Verified and allowed to work.
create function private.current_working_driver() returns uuid
language sql stable security definer set search_path = '' as $$
  select d.id from public.drivers d where d.id = private.current_driver() and d.status = 'active';
$$;

-- ================================================================ driver functions
-- What the driver's tracking panel needs: settings, the open session, the current trip, the last accepted reading.
create function public.driver_tracking_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_driver uuid := private.current_driver();
  s public.tracking_settings := private.tracking_settings();
  v_session public.driver_duty_sessions;
  v_device text;
  v_trip record;
  v_last public.driver_latest_locations;
begin
  if v_driver is null then raise exception 'NOT_ALLOWED'; end if;
  select * into v_session from public.driver_duty_sessions where driver_id = v_driver and status = 'on_duty';
  if v_session.id is not null then
    select device_identifier into v_device from public.driver_devices where id = v_session.device_id and active;
  end if;
  select * into v_trip from private.driver_live_trip(v_driver);
  select * into v_last from public.driver_latest_locations where driver_id = v_driver and session_id = v_session.id;
  return jsonb_build_object(
    'enabled', s.tracking_enabled,
    'can_work', private.current_working_driver() is not null,
    'interval', case when v_trip.booking_id is not null then s.active_trip_interval_seconds else s.duty_interval_seconds end,
    'trip_interval', s.active_trip_interval_seconds, 'duty_interval', s.duty_interval_seconds,
    'session', case when v_session.id is not null then jsonb_build_object('id', v_session.id, 'started_at', v_session.started_at, 'device', v_device) end,
    'trip', case when v_trip.booking_id is not null then jsonb_build_object(
      'id', v_trip.booking_id, 'status', v_trip.status,
      'reference', (select reference from public.bookings where id = v_trip.booking_id)) end,
    'last', case when v_last.driver_id is not null then jsonb_build_object('at', v_last.recorded_at, 'received_at', v_last.received_at, 'accuracy', v_last.accuracy_m) end);
end $$;

-- Going on duty: registers this phone (retiring any other), opens a session and records consent to tracking.
create function public.driver_start_duty(p_device text, p_platform text, p_device_name text default null, p_app_version text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_driver uuid := private.current_working_driver();
  v_device uuid;
  v_session uuid;
begin
  if v_driver is null then raise exception 'NOT_ALLOWED'; end if;
  if not (private.tracking_settings()).tracking_enabled then raise exception 'TRACKING_DISABLED'; end if;
  if p_device is null or p_device !~ '^[A-Za-z0-9-]{16,64}$' or p_platform not in ('web', 'android', 'ios') then
    raise exception 'INVALID_INPUT';
  end if;
  perform 1 from public.drivers where id = v_driver for update;
  update public.driver_devices set active = false, revoked_at = now()
  where driver_id = v_driver and active and device_identifier <> p_device;
  insert into public.driver_devices (driver_id, device_identifier, platform, device_name, app_version, last_seen_at)
  values (v_driver, p_device, p_platform, left(nullif(trim(p_device_name), ''), 80), left(nullif(trim(p_app_version), ''), 40), now())
  on conflict (driver_id, device_identifier) do update
    set active = true, revoked_at = null, platform = excluded.platform, last_seen_at = now(),
        device_name = coalesce(excluded.device_name, public.driver_devices.device_name),
        app_version = coalesce(excluded.app_version, public.driver_devices.app_version)
  returning id into v_device;
  select id into v_session from public.driver_duty_sessions where driver_id = v_driver and status = 'on_duty';
  if v_session is null then
    insert into public.driver_duty_sessions (driver_id, device_id) values (v_driver, v_device);
  else
    -- Same shift, new or reopened phone: the session moves to it and keeps its start time.
    update public.driver_duty_sessions set device_id = v_device where id = v_session;
  end if;
  return public.driver_tracking_state();
end $$;

-- Going off duty stops tracking. Not while a trip is under way: the customer is relying on it.
create function public.driver_end_duty() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_driver uuid := private.current_driver();
  v_trip record;
begin
  if v_driver is null then raise exception 'NOT_ALLOWED'; end if;
  select * into v_trip from private.driver_live_trip(v_driver);
  if v_trip.status in ('driver_en_route', 'driver_arrived', 'trip_started') then raise exception 'TRIP_IN_PROGRESS'; end if;
  update public.driver_duty_sessions set status = 'ended', ended_at = now(), end_reason = 'driver'
  where driver_id = v_driver and status = 'on_duty';
  return public.driver_tracking_state();
end $$;

-- A batch of real readings from the driver's current device (up to 60, oldest first or in any order).
-- Each is checked; readings that are invalid, too old, from the future, duplicates or too close together are skipped.
create function public.driver_report_locations(p_device text, p_points jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_driver uuid := private.current_working_driver();
  s public.tracking_settings := private.tracking_settings();
  v_session public.driver_duty_sessions;
  v_device public.driver_devices;
  v_trip record;
  v_vehicle uuid;
  v_trusts_phone boolean;
  v_last public.driver_latest_locations;
  v_last_at timestamptz;
  v_last_lat numeric;
  v_last_lng numeric;
  v_history_at timestamptz;
  p jsonb;
  v_lat numeric; v_lng numeric; v_at timestamptz; v_acc numeric; v_head numeric; v_speed numeric; v_alt numeric;
  v_gap interval;
  v_heartbeat interval;
  v_accepted int := 0;
  v_skipped int := 0;
  v_newest jsonb;
begin
  if v_driver is null then raise exception 'NOT_ALLOWED'; end if;
  if not s.tracking_enabled then raise exception 'TRACKING_DISABLED'; end if;
  select * into v_session from public.driver_duty_sessions where driver_id = v_driver and status = 'on_duty' for update;
  if v_session.id is null then raise exception 'NOT_ON_DUTY'; end if;
  select * into v_device from public.driver_devices where id = v_session.device_id;
  if v_device.id is null or not v_device.active or v_device.device_identifier is distinct from p_device then raise exception 'DEVICE_REPLACED'; end if;
  if jsonb_typeof(p_points) <> 'array' or jsonb_array_length(p_points) not between 1 and 60 then raise exception 'INVALID_INPUT'; end if;

  update public.driver_devices set last_seen_at = now() where id = v_device.id;
  select * into v_trip from private.driver_live_trip(v_driver);
  v_vehicle := coalesce(v_trip.vehicle_id, (select default_vehicle_id from public.drivers where id = v_driver));
  -- When a vehicle trusts its own tracker, phone readings are kept in the history but never shown as its live position.
  v_trusts_phone := v_vehicle is null or coalesce((select tracking_source from public.vehicles where id = v_vehicle), 'phone_gps') = 'phone_gps';
  v_gap := case when v_trip.booking_id is not null then interval '3 seconds' else make_interval(secs => greatest(10, s.duty_interval_seconds / 2)) end;
  v_heartbeat := case when v_trip.booking_id is not null then interval '45 seconds' else interval '120 seconds' end;

  select * into v_last from public.driver_latest_locations where driver_id = v_driver;
  v_last_at := v_last.recorded_at; v_last_lat := v_last.latitude; v_last_lng := v_last.longitude;
  select max(recorded_at) into v_history_at from public.driver_location_updates where driver_id = v_driver and session_id = v_session.id;

  for p in select value from jsonb_array_elements(p_points) order by value ->> 'at' loop
    begin
      v_lat := (p ->> 'lat')::numeric; v_lng := (p ->> 'lng')::numeric; v_at := (p ->> 'at')::timestamptz;
      v_acc := (p ->> 'accuracy')::numeric; v_head := (p ->> 'heading')::numeric;
      v_speed := (p ->> 'speed')::numeric; v_alt := (p ->> 'altitude')::numeric;
    exception when others then
      v_skipped := v_skipped + 1; continue;
    end;
    if v_lat is null or v_lng is null or v_at is null or v_lat not between -90 and 90 or v_lng not between -180 and 180
       or (v_lat = 0 and v_lng = 0)
       or v_at > now() + interval '2 minutes' or v_at < now() - interval '12 hours' or v_at < v_session.started_at - interval '1 minute'
       or (v_acc is not null and (v_acc < 0 or v_acc > 2000))
       or (v_last_at is not null and v_at <= v_last_at)
       or (v_last_at is not null and v_at - v_last_at < v_gap) then
      v_skipped := v_skipped + 1; continue;
    end if;
    v_acc := round(v_acc, 1);
    v_head := case when v_head >= 0 and v_head < 360 then round(v_head, 1) end;
    v_speed := case when v_speed >= 0 and v_speed < 400 then round(v_speed, 1) end;
    v_alt := case when v_alt between -500 and 9000 then round(v_alt, 1) end;
    v_lat := round(v_lat, 6); v_lng := round(v_lng, 6);
    -- Standing still: refresh the latest position, but add to the history only now and then.
    if v_history_at is null or v_last_lat is null or v_at - v_history_at >= v_heartbeat
       or private.distance_m(v_last_lat, v_last_lng, v_lat, v_lng) >= s.min_move_metres then
      insert into public.driver_location_updates (booking_id, driver_id, session_id, vehicle_id, device_id, latitude, longitude,
        accuracy_m, heading, speed_kmh, altitude_m, source, recorded_at)
      values (v_trip.booking_id, v_driver, v_session.id, v_vehicle, v_device.id, v_lat, v_lng, v_acc, v_head, v_speed, v_alt, 'phone_gps', v_at);
      v_history_at := v_at;
    end if;
    v_last_at := v_at; v_last_lat := v_lat; v_last_lng := v_lng;
    v_accepted := v_accepted + 1;
    v_newest := jsonb_build_object('lat', v_lat, 'lng', v_lng, 'at', v_at, 'accuracy', v_acc, 'heading', v_head, 'speed', v_speed, 'altitude', v_alt);
  end loop;

  if v_newest is not null and v_trusts_phone then
    insert into public.driver_latest_locations (driver_id, session_id, booking_id, vehicle_id, latitude, longitude, accuracy_m, heading,
      speed_kmh, altitude_m, source, recorded_at, received_at)
    values (v_driver, v_session.id, v_trip.booking_id, v_vehicle, (v_newest ->> 'lat')::numeric, (v_newest ->> 'lng')::numeric,
      (v_newest ->> 'accuracy')::numeric, (v_newest ->> 'heading')::numeric, (v_newest ->> 'speed')::numeric, (v_newest ->> 'altitude')::numeric,
      'phone_gps', (v_newest ->> 'at')::timestamptz, now())
    on conflict (driver_id) do update set session_id = excluded.session_id, booking_id = excluded.booking_id, vehicle_id = excluded.vehicle_id,
      latitude = excluded.latitude, longitude = excluded.longitude, accuracy_m = excluded.accuracy_m, heading = excluded.heading,
      speed_kmh = excluded.speed_kmh, altitude_m = excluded.altitude_m, source = excluded.source, recorded_at = excluded.recorded_at,
      received_at = excluded.received_at;
  end if;
  return jsonb_build_object('accepted', v_accepted, 'skipped', v_skipped, 'trip', v_trip.booking_id,
    'interval', case when v_trip.booking_id is not null then s.active_trip_interval_seconds else s.duty_interval_seconds end);
end $$;

-- The old one-reading call is replaced by the batch above, which needs a duty session and a registered device.
drop function public.driver_share_location(uuid, numeric, numeric, numeric, numeric, numeric);

-- A suspended, deactivated or removed driver stops being tracked at once.
create function private.end_duty_when_not_working() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'active' or not new.is_active then
    update public.driver_duty_sessions set status = 'ended', ended_at = now(), end_reason = 'suspended'
    where driver_id = new.id and status = 'on_duty';
  end if;
  return new;
end $$;
create trigger drivers_end_duty after update of status, is_active on public.drivers
  for each row execute function private.end_duty_when_not_working();

-- ================================================================ the customer's view
-- When the customer may see the driver: from the configured time before pickup (or earlier, if the owner allows it)
-- while the driver is on the way, and always once they have arrived or the trip has started. Never after it ends.
create function private.customer_can_track(b public.bookings) returns boolean
language sql stable security definer set search_path = '' as $$
  select b.status in ('driver_arrived', 'trip_started')
    or (b.status in ('driver_accepted', 'driver_en_route')
        and (b.tracking_override_at is not null
             or now() >= b.starts_at - make_interval(mins => (private.tracking_settings()).customer_visibility_minutes)));
$$;

drop function public.trip_tracking(uuid);
create function public.trip_tracking(p_booking uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  s public.tracking_settings := private.tracking_settings();
  v_staff boolean := private.can_manage('kalai-travels');
  v_driver uuid;
  v_visible boolean;
  l public.driver_latest_locations;
  v_age int;
  v_since timestamptz;
begin
  select * into b from public.bookings where id = p_booking;
  if not found or not (v_staff or (b.customer_id = (select auth.uid()) and private.current_app_role() is not null)) then
    raise exception 'NOT_FOUND';
  end if;
  select driver_id into v_driver from public.booking_assignments where booking_id = p_booking and is_active;
  v_visible := v_staff or private.customer_can_track(b);
  v_since := b.starts_at - make_interval(mins => s.customer_visibility_minutes);
  if v_visible and v_driver is not null then
    select * into l from public.driver_latest_locations where driver_id = v_driver;
    -- A customer sees only a reading made for this trip, or during its window, and only while it is recent.
    if l.driver_id is not null and not v_staff and not (
         (l.booking_id = p_booking or l.recorded_at >= least(v_since, coalesce(b.tracking_override_at, v_since)))
         and l.recorded_at > now() - make_interval(secs => s.stale_seconds)) then
      l := null;
    end if;
  end if;
  if not v_staff and v_visible then
    -- At most one access record per customer and trip every ten minutes, as the page checks often.
    if not exists (select 1 from public.tracking_access_log where viewer_id = (select auth.uid()) and booking_id = p_booking
                   and action = 'customer_view' and created_at > now() - interval '10 minutes') then
      insert into public.tracking_access_log (viewer_id, action, driver_id, booking_id) values ((select auth.uid()), 'customer_view', v_driver, p_booking);
    end if;
  end if;
  v_age := case when l.driver_id is not null then extract(epoch from now() - l.recorded_at)::int end;
  return jsonb_build_object(
    'status', b.status, 'starts_at', b.starts_at, 'visible', v_visible, 'visible_from', v_since,
    'override', b.tracking_override_at is not null, 'ended', b.status in ('trip_completed', 'cancelled', 'rejected'),
    'pickup', b.pickup_location, 'drop', b.drop_location,
    'pickup_point', case when b.pickup_lat is not null then jsonb_build_array(b.pickup_lat, b.pickup_lng) end,
    'drop_point', case when b.drop_lat is not null then jsonb_build_array(b.drop_lat, b.drop_lng) end,
    'polyline', b.route_polyline,
    'thresholds', jsonb_build_object('fresh', s.fresh_seconds, 'stale', s.stale_seconds),
    'location', case when l.driver_id is not null then jsonb_build_object(
      'lat', l.latitude, 'lng', l.longitude, 'accuracy', l.accuracy_m, 'heading', l.heading,
      'speed', l.speed_kmh, 'at', l.recorded_at, 'age', v_age, 'source', l.source) end,
    'distance_to_pickup_m', case when l.driver_id is not null and b.pickup_lat is not null
      and b.status in ('driver_accepted', 'driver_en_route') then round(private.distance_m(l.latitude, l.longitude, b.pickup_lat, b.pickup_lng)) end);
end $$;

-- The owner lets a customer follow the driver earlier than usual, for example when the driver leaves early.
create function public.set_tracking_override(p_booking uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_manage('kalai-travels') then raise exception 'NOT_ALLOWED'; end if;
  update public.bookings
  set tracking_override_at = case when p_on then now() end, tracking_override_by = case when p_on then (select auth.uid()) end
  where id = p_booking;
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into public.tracking_access_log (viewer_id, action, booking_id)
  values ((select auth.uid()), case when p_on then 'override_on' else 'override_off' end, p_booking);
end $$;

-- ================================================================ the owner's live view
-- Every approved driver with duty state, vehicle, current trip and latest reading; summary counts; and alerts
-- computed from real data against the configured thresholds. One call per refresh.
create function public.tracking_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.tracking_settings := private.tracking_settings();
  v_drivers jsonb;
  v_alerts jsonb;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not private.can_manage('kalai-travels') then raise exception 'NOT_ALLOWED'; end if;

  with live as (
    select d.id, d.full_name, d.phone, d.employee_code, d.status, d.default_vehicle_id,
      (select p.photo_path from public.driver_profiles p where p.driver_id = d.id) photo_path,
      ses.id session_id, ses.started_at duty_since, dev.platform, dev.last_seen_at,
      t.booking_id, t.vehicle_id trip_vehicle, t.status trip_status,
      l.latitude, l.longitude, l.accuracy_m, l.heading, l.speed_kmh, l.recorded_at, l.received_at, l.source, l.session_id location_session,
      (select count(*) from public.booking_assignments a join public.bookings b on b.id = a.booking_id
        where a.is_active and a.driver_id = d.id and b.status = 'driver_assigned') awaiting_accept,
      (select b.id from public.booking_assignments a join public.bookings b on b.id = a.booking_id
        where a.is_active and a.driver_id = d.id and b.status in ('driver_assigned', 'driver_accepted') and b.starts_at > now()
        order by b.starts_at limit 1) next_booking
    from public.drivers d
    left join public.driver_duty_sessions ses on ses.driver_id = d.id and ses.status = 'on_duty'
    left join public.driver_devices dev on dev.id = ses.device_id
    left join lateral (select * from private.driver_live_trip(d.id)) t on true
    left join public.driver_latest_locations l on l.driver_id = d.id
    where d.is_active and d.status = 'active'
  ), shaped as (
    select live.*,
      extract(epoch from now() - recorded_at)::int age,
      case when recorded_at is null then 'none'
           when now() - recorded_at <= make_interval(secs => s.fresh_seconds) then 'fresh'
           when now() - recorded_at <= make_interval(secs => s.stale_seconds) then 'delayed'
           when now() - recorded_at <= make_interval(secs => s.offline_seconds) then 'stale'
           else 'lost' end freshness,
      case when trip_status in ('driver_en_route', 'driver_arrived', 'trip_started') then 'on_trip'
           when session_id is null then 'offline'
           when trip_status = 'driver_accepted' or awaiting_accept > 0 then 'assigned'
           else 'available' end state,
      coalesce(trip_vehicle, default_vehicle_id) vehicle
    from live
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'name', x.full_name, 'phone', x.phone, 'code', x.employee_code, 'photo', x.photo_path,
      'state', x.state, 'freshness', x.freshness, 'on_duty', x.session_id is not null, 'duty_since', x.duty_since,
      'platform', x.platform, 'device_seen_at', x.last_seen_at, 'awaiting_accept', x.awaiting_accept,
      'vehicle', (select jsonb_build_object('id', v.id, 'name', v.name, 'registration', v.registration_number, 'category', c.name_en,
                   'category_id', c.id, 'source', v.tracking_source)
                  from public.vehicles v join public.vehicle_categories c on c.id = v.category_id where v.id = x.vehicle),
      'trip', (select jsonb_build_object('id', b.id, 'reference', b.reference, 'status', b.status, 'starts_at', b.starts_at,
                 'pickup', b.pickup_location, 'drop', b.drop_location, 'contact', b.contact_name,
                 'pickup_point', case when b.pickup_lat is not null then jsonb_build_array(b.pickup_lat, b.pickup_lng) end,
                 'drop_point', case when b.drop_lat is not null then jsonb_build_array(b.drop_lat, b.drop_lng) end,
                 'polyline', b.route_polyline, 'override', b.tracking_override_at is not null)
               from public.bookings b where b.id = coalesce(x.booking_id, x.next_booking)),
      'location', case when x.recorded_at is not null then jsonb_build_object(
        'lat', x.latitude, 'lng', x.longitude, 'accuracy', x.accuracy_m, 'heading', x.heading, 'speed', x.speed_kmh,
        'at', x.recorded_at, 'received_at', x.received_at, 'age', x.age, 'source', x.source,
        'this_shift', x.session_id is not null and x.location_session = x.session_id) end
    ) order by (x.state = 'offline'), x.full_name), '[]') into v_drivers
  from shaped x;

  select coalesce(jsonb_agg(a order by a ->> 'level', a ->> 'at'), '[]') into v_alerts from (
    -- The phone stopped reporting during a trip that is under way.
    select jsonb_build_object('kind', 'gps_lost', 'level', '1-high', 'driver', d ->> 'id', 'name', d ->> 'name',
      'booking', d -> 'trip' ->> 'id', 'reference', d -> 'trip' ->> 'reference', 'at', d -> 'location' ->> 'at') a
    from jsonb_array_elements(v_drivers) d
    where d ->> 'state' = 'on_trip' and (d ->> 'freshness' in ('stale', 'lost', 'none') or not coalesce((d -> 'location' ->> 'this_shift')::boolean, false))
    union all
    -- On duty, but the phone has gone quiet for longer than the offline threshold.
    select jsonb_build_object('kind', 'went_offline', 'level', '2-medium', 'driver', d ->> 'id', 'name', d ->> 'name',
      'at', coalesce(d ->> 'device_seen_at', d ->> 'duty_since'))
    from jsonb_array_elements(v_drivers) d
    where (d ->> 'on_duty')::boolean and d ->> 'state' <> 'on_trip'
      and coalesce((d ->> 'device_seen_at')::timestamptz, (d ->> 'duty_since')::timestamptz) < now() - make_interval(secs => s.offline_seconds)
    union all
    -- Assigned but not accepted after the configured time, or with pickup less than two hours away.
    select jsonb_build_object('kind', 'not_accepted', 'level', case when b.starts_at < now() + interval '2 hours' then '1-high' else '2-medium' end,
      'driver', a.driver_id, 'name', d.full_name, 'booking', b.id, 'reference', b.reference, 'at', a.created_at, 'starts_at', b.starts_at)
    from public.booking_assignments a join public.bookings b on b.id = a.booking_id join public.drivers d on d.id = a.driver_id
    where a.is_active and b.status = 'driver_assigned'
      and (a.created_at < now() - make_interval(mins => s.accept_alert_minutes) or b.starts_at < now() + interval '2 hours')
    union all
    -- Within the arrival radius of the pickup point but not yet marked as arrived.
    select jsonb_build_object('kind', 'near_pickup', 'level', '3-info', 'driver', d ->> 'id', 'name', d ->> 'name',
      'booking', d -> 'trip' ->> 'id', 'reference', d -> 'trip' ->> 'reference', 'at', d -> 'location' ->> 'at',
      'metres', round(private.distance_m((d -> 'location' ->> 'lat')::numeric, (d -> 'location' ->> 'lng')::numeric,
                      (d -> 'trip' -> 'pickup_point' ->> 0)::numeric, (d -> 'trip' -> 'pickup_point' ->> 1)::numeric)))
    from jsonb_array_elements(v_drivers) d
    where d -> 'trip' ->> 'status' in ('driver_accepted', 'driver_en_route') and d -> 'trip' -> 'pickup_point' is not null
      and d ->> 'freshness' in ('fresh', 'delayed')
      and private.distance_m((d -> 'location' ->> 'lat')::numeric, (d -> 'location' ->> 'lng')::numeric,
            (d -> 'trip' -> 'pickup_point' ->> 0)::numeric, (d -> 'trip' -> 'pickup_point' ->> 1)::numeric) <= s.arrival_radius_metres
    union all
    -- The pickup time has passed and the driver has not arrived.
    select jsonb_build_object('kind', 'late', 'level', '1-high', 'driver', a.driver_id, 'name', d.full_name, 'booking', b.id,
      'reference', b.reference, 'at', b.starts_at, 'minutes', extract(epoch from now() - b.starts_at)::int / 60)
    from public.booking_assignments a join public.bookings b on b.id = a.booking_id join public.drivers d on d.id = a.driver_id
    where a.is_active and b.status in ('driver_accepted', 'driver_en_route') and b.starts_at < now() - interval '5 minutes'
      and b.starts_at > now() - interval '12 hours'
    union all
    -- A trip's vehicle or driver changed in the last six hours.
    select jsonb_build_object('kind', 'reassigned', 'level', '3-info', 'booking', b.id, 'reference', b.reference, 'at', cur.created_at,
      'name', (select full_name from public.drivers where id = cur.driver_id))
    from public.booking_assignments cur join public.bookings b on b.id = cur.booking_id
    where cur.is_active and cur.created_at > now() - interval '6 hours'
      and b.status not in ('trip_completed', 'cancelled', 'rejected')
      and exists (select 1 from public.booking_assignments old where old.booking_id = cur.booking_id and not old.is_active)
  ) alerts;

  return jsonb_build_object(
    'now', now(),
    'settings', jsonb_build_object('enabled', s.tracking_enabled, 'fresh', s.fresh_seconds, 'stale', s.stale_seconds, 'offline', s.offline_seconds,
      'trip_interval', s.active_trip_interval_seconds, 'duty_interval', s.duty_interval_seconds),
    'summary', jsonb_build_object(
      'approved', jsonb_array_length(v_drivers),
      'on_duty', (select count(*) from jsonb_array_elements(v_drivers) d where (d ->> 'on_duty')::boolean),
      'on_trip', (select count(*) from jsonb_array_elements(v_drivers) d where d ->> 'state' = 'on_trip'),
      'available', (select count(*) from jsonb_array_elements(v_drivers) d where d ->> 'state' = 'available'),
      'offline', (select count(*) from jsonb_array_elements(v_drivers) d where d ->> 'state' = 'offline'),
      'stale', (select count(*) from jsonb_array_elements(v_drivers) d where d ->> 'state' <> 'offline' and d ->> 'freshness' in ('stale', 'lost', 'none')),
      'active_bookings', (select count(*) from public.bookings where status in ('driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started')),
      'completed_today', (select count(distinct h.booking_id) from public.booking_status_history h
        where h.status = 'trip_completed' and (h.created_at at time zone 'Asia/Kolkata')::date = v_today)),
    'drivers', v_drivers,
    'alerts', v_alerts);
end $$;

-- How many trips under way have lost their driver's position. For the menu badge.
create function public.tracking_alert_count() returns int
language sql stable security definer set search_path = '' as $$
  select case when private.can_manage('kalai-travels') then (
    select count(*)::int from public.booking_assignments a
    join public.bookings b on b.id = a.booking_id
    left join public.driver_latest_locations l on l.driver_id = a.driver_id
    where a.is_active and b.status in ('driver_en_route', 'driver_arrived', 'trip_started')
      and (l.recorded_at is null or l.recorded_at < now() - make_interval(secs => (private.tracking_settings()).stale_seconds))) end;
$$;

-- The route a driver actually took, for one trip or a time range within the retention period. Recorded in the access log.
create function public.tracking_driver_trail(p_driver uuid, p_booking uuid default null, p_from timestamptz default null, p_to timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_points jsonb;
begin
  if not private.can_manage('kalai-travels') then raise exception 'NOT_ALLOWED'; end if;
  if p_booking is null and p_from is null then raise exception 'INVALID_INPUT'; end if;
  select coalesce(jsonb_agg(jsonb_build_array(u.latitude, u.longitude, u.recorded_at, u.speed_kmh, u.source) order by u.recorded_at), '[]') into v_points
  from (
    select * from public.driver_location_updates
    where driver_id = p_driver and (p_booking is null or booking_id = p_booking)
      and (p_from is null or recorded_at >= p_from) and (p_to is null or recorded_at <= p_to)
    order by recorded_at desc limit 3000
  ) u;
  insert into public.tracking_access_log (viewer_id, action, driver_id, booking_id) values ((select auth.uid()), 'view_trail', p_driver, p_booking);
  return v_points;
end $$;

-- ================================================================ upkeep (server only)
-- Deletes history older than the retention period, ends duty sessions abandoned for 12 hours, and trims the access log after two years.
create function public.tracking_upkeep() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_days int := (private.tracking_settings()).retention_days;
  v_deleted int;
  v_ended int;
begin
  delete from public.driver_location_updates where recorded_at < now() - make_interval(days => v_days);
  get diagnostics v_deleted = row_count;
  update public.driver_duty_sessions ses set status = 'ended', ended_at = now(), end_reason = 'expired'
  where ses.status = 'on_duty' and ses.started_at < now() - interval '12 hours'
    and coalesce((select last_seen_at from public.driver_devices where id = ses.device_id), ses.started_at) < now() - interval '12 hours';
  get diagnostics v_ended = row_count;
  delete from public.tracking_access_log where created_at < now() - interval '2 years';
  return jsonb_build_object('deleted_points', v_deleted, 'ended_sessions', v_ended);
end $$;

-- For a future vehicle tracker integration, called by the server after it has authenticated the tracker's provider.
-- Accepts readings only from a registered, active device whose vehicle is set to trust its tracker.
create function public.tracker_report_locations(p_device text, p_points jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t public.vehicle_tracking_devices;
  v_booking uuid;
  v_driver uuid;
  v_last timestamptz;
  p jsonb;
  v_lat numeric; v_lng numeric; v_at timestamptz;
  v_newest jsonb;
  v_accepted int := 0;
begin
  select * into t from public.vehicle_tracking_devices where device_identifier = p_device and status = 'active';
  if t.id is null then raise exception 'UNKNOWN_DEVICE'; end if;
  if (select tracking_source from public.vehicles where id = t.vehicle_id) <> 'vehicle_tracker' then raise exception 'NOT_ALLOWED'; end if;
  if jsonb_typeof(p_points) <> 'array' or jsonb_array_length(p_points) not between 1 and 200 then raise exception 'INVALID_INPUT'; end if;
  select a.booking_id, a.driver_id into v_booking, v_driver
  from public.booking_assignments a join public.bookings b on b.id = a.booking_id
  where a.is_active and a.vehicle_id = t.vehicle_id and b.status in ('driver_accepted', 'driver_en_route', 'driver_arrived', 'trip_started')
  order by b.starts_at limit 1;
  select max(recorded_at) into v_last from public.driver_location_updates where vehicle_id = t.vehicle_id and source = 'vehicle_tracker';
  for p in select value from jsonb_array_elements(p_points) order by value ->> 'at' loop
    begin
      v_lat := (p ->> 'lat')::numeric; v_lng := (p ->> 'lng')::numeric; v_at := (p ->> 'at')::timestamptz;
    exception when others then continue;
    end;
    if v_lat not between -90 and 90 or v_lng not between -180 and 180 or v_at > now() + interval '2 minutes'
       or v_at < now() - interval '24 hours' or (v_last is not null and v_at <= v_last) then continue; end if;
    insert into public.driver_location_updates (booking_id, driver_id, vehicle_id, latitude, longitude, speed_kmh, heading, source, recorded_at)
    values (v_booking, v_driver, t.vehicle_id, round(v_lat, 6), round(v_lng, 6),
      case when (p ->> 'speed')::numeric between 0 and 399 then round((p ->> 'speed')::numeric, 1) end,
      case when (p ->> 'heading')::numeric >= 0 and (p ->> 'heading')::numeric < 360 then round((p ->> 'heading')::numeric, 1) end,
      'vehicle_tracker', v_at);
    v_last := v_at; v_accepted := v_accepted + 1;
    v_newest := jsonb_build_object('lat', round(v_lat, 6), 'lng', round(v_lng, 6), 'at', v_at);
  end loop;
  update public.vehicle_tracking_devices set last_seen_at = now() where id = t.id;
  if v_newest is not null and v_driver is not null then
    insert into public.driver_latest_locations (driver_id, booking_id, vehicle_id, latitude, longitude, source, recorded_at)
    values (v_driver, v_booking, t.vehicle_id, (v_newest ->> 'lat')::numeric, (v_newest ->> 'lng')::numeric, 'vehicle_tracker', (v_newest ->> 'at')::timestamptz)
    on conflict (driver_id) do update set booking_id = excluded.booking_id, vehicle_id = excluded.vehicle_id, latitude = excluded.latitude,
      longitude = excluded.longitude, accuracy_m = null, heading = null, speed_kmh = null, altitude_m = null, source = excluded.source,
      recorded_at = excluded.recorded_at, received_at = now(), session_id = null;
  end if;
  return jsonb_build_object('accepted', v_accepted);
end $$;

-- ================================================================ audit, version
do $$
declare t text;
begin
  foreach t in array array['tracking_settings', 'vehicle_tracking_devices', 'driver_devices', 'driver_duty_sessions'] loop
    execute format('create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function private.audit()', t);
  end loop;
end $$;
create or replace function public.platform_version() returns int language sql immutable set search_path = '' as $$ select 11 $$;

-- ================================================================ row level security
do $$
declare t text;
begin
  foreach t in array array['tracking_settings', 'driver_devices', 'driver_duty_sessions', 'vehicle_tracking_devices',
                           'driver_latest_locations', 'tracking_access_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
revoke all on public.driver_location_updates from anon, authenticated;

-- The owner reads everything and changes settings and trackers. Drivers and customers go through the functions above.
grant select, update on public.tracking_settings to authenticated;
create policy "the owner reads tracking settings" on public.tracking_settings for select to authenticated using ((select private.is_super_admin()));
create policy "the owner changes tracking settings" on public.tracking_settings for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
grant select, insert, update, delete on public.vehicle_tracking_devices to authenticated;
create policy "the owner manages trackers" on public.vehicle_tracking_devices for all to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
grant select on public.driver_devices, public.driver_duty_sessions, public.tracking_access_log, public.driver_latest_locations to authenticated;
create policy "the owner reads devices" on public.driver_devices for select to authenticated using ((select private.is_super_admin()));
create policy "the owner reads duty sessions" on public.driver_duty_sessions for select to authenticated using ((select private.is_super_admin()));
create policy "the owner reads the access log" on public.tracking_access_log for select to authenticated using ((select private.is_super_admin()));
create policy "the owner reads latest positions" on public.driver_latest_locations for select to authenticated using ((select private.is_super_admin()));

-- ================================================================ function permissions
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p
           where (p.pronamespace = 'public'::regnamespace and p.proname in (
                    'driver_tracking_state', 'driver_start_duty', 'driver_end_duty', 'driver_report_locations', 'trip_tracking',
                    'set_tracking_override', 'tracking_overview', 'tracking_alert_count', 'tracking_driver_trail', 'tracking_upkeep',
                    'tracker_report_locations'))
              or (p.pronamespace = 'private'::regnamespace and p.proname in (
                    'tracking_settings', 'check_tracking_source', 'distance_m', 'driver_live_trip', 'current_working_driver',
                    'end_duty_when_not_working', 'customer_can_track')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.driver_tracking_state(), public.driver_start_duty(text, text, text, text), public.driver_end_duty(),
  public.driver_report_locations(text, jsonb), public.trip_tracking(uuid), public.set_tracking_override(uuid, boolean),
  public.tracking_overview(), public.tracking_alert_count(), public.tracking_driver_trail(uuid, uuid, timestamptz, timestamptz)
to authenticated;
-- Server only (service role): tracking_upkeep, tracker_report_locations.
