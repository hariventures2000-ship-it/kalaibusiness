-- Kalai Agency platform, part 5: new trip types and booking states.
-- Kept on its own because PostgreSQL only lets a new enum value be used after the
-- transaction that added it has finished. The next migration uses these values.

alter type public.trip_type add value if not exists 'airport';

-- Before staff confirmation: the customer chose to pay online and has not paid yet.
alter type public.booking_status add value if not exists 'awaiting_payment' before 'pending';
alter type public.booking_status add value if not exists 'payment_failed' after 'awaiting_payment';
-- The driver's progress towards the pickup.
alter type public.booking_status add value if not exists 'driver_accepted' after 'driver_assigned';
alter type public.booking_status add value if not exists 'driver_en_route' after 'driver_accepted';
alter type public.booking_status add value if not exists 'driver_arrived' after 'driver_en_route';
-- Too close to the trip to cancel directly: staff decide.
alter type public.booking_status add value if not exists 'cancellation_requested' after 'trip_completed';

-- Refunds are a property of the money, not of the trip, so they live on the payment status.
alter type public.payment_status add value if not exists 'refund_pending';
alter type public.payment_status add value if not exists 'partially_refunded';
alter type public.payment_status add value if not exists 'refunded';
