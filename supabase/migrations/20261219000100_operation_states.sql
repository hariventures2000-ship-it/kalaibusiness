-- Kalai Agency platform, part 7: new states that the next file uses.
-- New enum values must be committed before anything can use them, so they live in their own file.
-- Adds to what exists. Nothing here deletes data.

-- A vehicle that is fine but cannot be booked for now (for example, kept for private use).
alter type public.vehicle_status add value if not exists 'unavailable';
