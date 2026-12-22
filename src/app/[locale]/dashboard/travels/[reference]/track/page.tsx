import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/account/Panel";
import { TripTracker } from "@/components/booking/TripTracker";
import { ButtonLink } from "@/components/ui/Button";
import type { TripTracking } from "@/actions/tracking";
import { requireAccount } from "@/lib/auth";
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
  const supabase = await createClient();
  const { data: booking } = await supabase.from("bookings").select("id, reference").eq("customer_id", profile.id).eq("reference", reference).maybeSingle();
  if (!booking) notFound();
  const { data, error } = await supabase.rpc("trip_tracking", { p_booking: booking.id });
  if (error || !data) notFound();
  const t = await getTranslations("travel.track");
  const common = await getTranslations("common");
  const { status, visible, starts_at, pickup, drop, location } = data as TripTracking;
  return (
    <>
      <PageTitle
        title={t("tripTitle", { reference })}
        text={t("text")}
        action={<ButtonLink href={`/dashboard/travels/${reference}`} variant="glass" className="!min-h-11 !px-5 !py-2">{common("back")}</ButtonLink>}
      />
      <TripTracker bookingId={booking.id} initial={{ status, visible, starts_at, pickup, drop, location }} mapAvailable={isMapsConfigured} />
    </>
  );
}
