-- DEVELOPMENT ONLY. Invented vehicles and rates for trying the booking steps.
-- Never run this on the live project: add your real fleet in the admin site instead.
-- To remove it:  delete from public.vehicles where name like 'SAMPLE %';

with new_vehicles as (
  insert into public.vehicles (category_id, name, registration_number, seats, luggage_bags, has_ac, features, status)
  select c.id, v.name, v.registration, v.seats, v.bags, v.ac, v.features, 'active'
  from (values
    ('Sedan', 'SAMPLE Sedan', 'SAMPLE-01', 4, 2, true, array['Music system']),
    ('SUV', 'SAMPLE SUV', 'SAMPLE-02', 6, 4, true, array['Roof carrier']),
    ('12-Seater', 'SAMPLE Tempo Traveller', 'SAMPLE-03', 12, 10, true, array['Pushback seats']),
    ('Minivan', 'SAMPLE Minivan', 'SAMPLE-04', 7, 5, false, '{}'::text[]),
    ('Mini Bus', 'SAMPLE Mini Bus', 'SAMPLE-05', 24, 20, true, '{}'::text[])
  ) as v (category, name, registration, seats, bags, ac, features)
  join public.vehicle_categories c on c.name_en = v.category
  on conflict (registration_number) do nothing
  returning id, name
)
insert into public.vehicle_pricing (vehicle_id, model, rate, minimum_charge, included_km_per_day, extra_km_rate, driver_allowance_per_day, night_charge)
select v.id, p.model::public.pricing_model, p.rate, p.minimum, p.km, p.extra, p.allowance, p.night
from new_vehicles v
join (values
  ('SAMPLE Sedan', 'per_km', 10, 500, 100, null, 300, 200),
  ('SAMPLE SUV', 'per_km', 15, 800, 100, null, 300, 200),
  ('SAMPLE Tempo Traveller', 'full_day', 5000, 0, 200, 20, 500, 300),
  ('SAMPLE Minivan', 'hourly', 400, 1600, null, null, 0, 0)
) as p (name, model, rate, minimum, km, extra, allowance, night) on p.name = v.name;
-- The sample bus has no prices on purpose, so it shows "Price on request".
