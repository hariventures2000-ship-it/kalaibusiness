import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/account/Panel";
import { TripTracker } from "@/components/booking/TripTracker";
import { ButtonLink } from "@/components/ui/Button";
import { pickTracking, type TripTracking } from "@/lib/tracking";
import { requireAccount } from "@/lib/auth";
import { getBooking } from "@/lib/customer";
import { isMapsConfigured } from "@/lib/maps";
import { createClient } from "@/lib/supabase/server";
import { isBookingReference } from "@/lib/booking";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("travel.nav"))("track") };
}

export default async function TrackTripPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const { profile } = await requireAccount(`/dashboard/travels/${reference}/track`);
  if (!isBookingReference(reference)) notFound();
  const detail = await getBooking(profile.id, reference);
  if (!detail) notFound();
  const { booking, contact } = detail;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("trip_tracking", { p_booking: booking.id });
  if (error || !data) notFound();
  const t = await getTranslations("travel.track");
  const common = await getTranslations("common");
  return (
    <>
      <PageTitle
        title={t("tripTitle", { reference })}
        text={t("text")}
        action={<ButtonLink href={`/dashboard/travels/${reference}`} variant="glass" className="!min-h-11 !px-5 !py-2">{common("back")}</ButtonLink>}
      />
      <TripTracker bookingId={booking.id} initial={pickTracking(data as TripTracking)} mapAvailable={isMapsConfigured}
        driver={contact ? { name: contact.driver_name, phone: contact.driver_phone, photo: contact.driverPhoto, vehicle: contact.vehicle_name, category: contact.category, registration: contact.registration_number } : null} />
    </>
  );
}
