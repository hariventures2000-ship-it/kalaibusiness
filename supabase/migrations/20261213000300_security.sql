-- Kalai Agency platform, part 3: who may do what.
-- Start from nothing, then grant exactly what each kind of user needs.

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges in schema private revoke execute on functions from public;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Role checks are used inside the policies below. They only describe the caller.
grant execute on function private.current_app_role(), private.is_super_admin(), private.is_staff(),
  private.can_manage(text), private.can_manage_drivers(), private.current_driver() to authenticated;

-- ---------------------------------------------------------------- functions
grant execute on function public.vehicle_catalog() to anon, authenticated;
grant execute on function
  public.quote_trip(uuid, public.trip_type, timestamptz, timestamptz, int, int),
  public.create_booking(uuid, uuid, public.trip_type, text, text, timestamptz, timestamptz, int, int, text, text, text, text, public.payment_method, text[]),
  public.cancel_booking(uuid, text),
  public.booking_contact(uuid),
  public.confirm_booking(uuid),
  public.reject_booking(uuid, text),
  public.assign_booking(uuid, uuid, uuid),
  public.set_trip_status(uuid, public.booking_status),
  public.set_final_fare(uuid, numeric),
  public.record_cash_payment(uuid, numeric, text),
  public.driver_trips(),
  public.driver_update_trip(uuid, public.booking_status),
  public.driver_update_phone(text),
  public.set_admin_account(uuid, public.app_role, boolean, boolean, text[]),
  public.link_driver_account(uuid, uuid),
  public.set_customer_status(uuid, public.account_status),
  public.admin_report(date, date)
to authenticated;
-- public.take_rate_limit stays with the service role only.

-- ---------------------------------------------------------------- public information
grant select on public.businesses, public.business_services, public.company_settings, public.social_links, public.testimonials to anon, authenticated;

create policy "anyone reads businesses" on public.businesses for select to anon, authenticated using (is_active);
create policy "anyone reads settings" on public.company_settings for select to anon, authenticated using (true);
create policy "anyone reads social links" on public.social_links for select to anon, authenticated using (true);
create policy "anyone reads active services" on public.business_services for select to anon, authenticated using (is_active);
create policy "anyone reads published reviews" on public.testimonials for select to anon, authenticated using (is_published);

-- ---------------------------------------------------------------- customers
grant select on public.profiles, public.user_roles, public.admin_profiles to authenticated;
-- Only these columns: email follows the sign-in account, status belongs to staff.
grant update (full_name, phone, avatar_path, preferred_language) on public.profiles to authenticated;
create policy "people read their own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));
create policy "people update their own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid()) and status = 'active') with check (id = (select auth.uid()));
create policy "people read their own role" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));
create policy "admins read their own access" on public.admin_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_super_admin()));

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "people read their notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "people mark their notifications" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- New enquiries are written by the server after validation and rate limiting.
grant select on public.customer_enquiries to authenticated;
grant update (status, response) on public.customer_enquiries to authenticated;
create policy "customers read their enquiries" on public.customer_enquiries for select to authenticated
  using (customer_id = (select auth.uid()) or private.can_manage(business_slug) or (business_slug is null and (select private.is_staff())));
create policy "staff handle enquiries" on public.customer_enquiries for update to authenticated
  using (private.can_manage(business_slug) or (business_slug is null and (select private.is_staff())))
  with check (private.can_manage(business_slug) or (business_slug is null and (select private.is_staff())));

-- ---------------------------------------------------------------- bookings
-- Reading only. Every change goes through the functions above.
grant select on public.bookings, public.booking_passengers, public.booking_status_history, public.booking_assignments, public.payments to authenticated;
create policy "owners and travel staff read bookings" on public.bookings for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.can_manage('kalai-travels')));
create policy "owners and travel staff read passengers" on public.booking_passengers for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy "owners and travel staff read history" on public.booking_status_history for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy "owners and travel staff read payments" on public.payments for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy "travel staff read assignments" on public.booking_assignments for select to authenticated
  using ((select private.can_manage('kalai-travels')));

-- ---------------------------------------------------------------- fleet
grant select, insert, update, delete on public.vehicle_categories, public.vehicles, public.vehicle_images,
  public.vehicle_pricing, public.vehicle_availability to authenticated;
create policy "travel staff manage categories" on public.vehicle_categories for all to authenticated
  using ((select private.can_manage('kalai-travels'))) with check ((select private.can_manage('kalai-travels')));
create policy "travel staff manage vehicles" on public.vehicles for all to authenticated
  using ((select private.can_manage('kalai-travels'))) with check ((select private.can_manage('kalai-travels')));
create policy "travel staff manage images" on public.vehicle_images for all to authenticated
  using ((select private.can_manage('kalai-travels'))) with check ((select private.can_manage('kalai-travels')));
create policy "travel staff manage pricing" on public.vehicle_pricing for all to authenticated
  using ((select private.can_manage('kalai-travels'))) with check ((select private.can_manage('kalai-travels')));
create policy "travel staff manage availability" on public.vehicle_availability for all to authenticated
  using ((select private.can_manage('kalai-travels'))) with check ((select private.can_manage('kalai-travels')));

-- ---------------------------------------------------------------- drivers
grant select on public.drivers to authenticated;
-- user_id is missing on purpose: linking an account goes through link_driver_account().
grant insert (full_name, phone, email, default_vehicle_id, is_active) on public.drivers to authenticated;
grant update (full_name, phone, email, default_vehicle_id, is_active) on public.drivers to authenticated;
grant select, insert, update on public.driver_profiles to authenticated;
create policy "staff and the driver read drivers" on public.drivers for select to authenticated
  using (user_id = (select auth.uid()) or (select private.can_manage('kalai-travels')));
create policy "driver managers add drivers" on public.drivers for insert to authenticated with check ((select private.can_manage_drivers()));
create policy "driver managers update drivers" on public.drivers for update to authenticated
  using ((select private.can_manage_drivers())) with check ((select private.can_manage_drivers()));
create policy "driver managers manage identity details" on public.driver_profiles for all to authenticated
  using ((select private.can_manage_drivers())) with check ((select private.can_manage_drivers()));

-- ---------------------------------------------------------------- business content
grant insert, update, delete on public.business_services, public.testimonials to authenticated;
create policy "staff read all services" on public.business_services for select to authenticated using (private.can_manage(business_slug));
create policy "staff manage services" on public.business_services for all to authenticated
  using (private.can_manage(business_slug)) with check (private.can_manage(business_slug));
create policy "staff manage reviews" on public.testimonials for all to authenticated
  using (private.can_manage(business_slug)) with check (private.can_manage(business_slug));

-- ---------------------------------------------------------------- super admin
grant update on public.company_settings to authenticated;
grant insert, update, delete on public.social_links to authenticated;
grant select on public.activity_logs to authenticated;
create policy "super admins change settings" on public.company_settings for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create policy "super admins manage social links" on public.social_links for all to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
create policy "super admins read the activity log" on public.activity_logs for select to authenticated using ((select private.is_super_admin()));

-- ---------------------------------------------------------------- file storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media', 'media', true, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('driver-documents', 'driver-documents', false, 4194304, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- media/<business>/...: public pictures of vehicles, products, and services.
create policy "staff manage business media" on storage.objects for all to authenticated
  using (bucket_id = 'media' and private.can_manage((storage.foldername(name))[1]))
  with check (bucket_id = 'media' and private.can_manage((storage.foldername(name))[1]));
-- avatars/<user id>/...: each person's own photo.
create policy "people manage their photo" on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- driver-documents/<driver id>/...: licences and verification papers.
create policy "driver managers manage documents" on storage.objects for all to authenticated
  using (bucket_id = 'driver-documents' and (select private.can_manage_drivers()))
  with check (bucket_id = 'driver-documents' and (select private.can_manage_drivers()));
