import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { AutoRefresh } from "@/components/HeaderTools";
import { travelsOnly } from "@/components/TravelsOnly";
import { requireOwner } from "@/lib/access";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

const liveStatuses = ["driver_accepted", "driver_en_route", "driver_arrived", "trip_started"];
/** Whole minutes since the phone's last report. */
const minutesSince = (at: string) => Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60_000));

type Assignment = { is_active: boolean; drivers: { full_name: string; phone: string } | null };
type Tracking = { location: { lat: number; lng: number; at: string; speed: number | null } | null };

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("live") };
}

/** Trips under way, with the last position each driver's phone reported. */
export default async function LivePage() {
  await requireOwner();
  const t = await getTranslations("live");
  const booking = await getTranslations("booking");
  const nav = await getTranslations("nav");
  const other = await travelsOnly(nav("live"));
  if (other) return other;
  const show = await getShow();
  const supabase = await createClient();
  const { data, error } = await supabase.from("bookings")
    .select("id, reference, status, pickup_location, drop_location, starts_at, contact_name, vehicle_name, booking_assignments(is_active, drivers(full_name, phone))")
    .in("status", liveStatuses).order("starts_at").limit(100);
  if (error) throw new Error(error.message);
  const trips = await Promise.all(data.map(async (trip) => {
    const { data: tracking } = await supabase.rpc("trip_tracking", { p_booking: trip.id });
    const assigned = (trip.booking_assignments as unknown as Assignment[]).find((item) => item.is_active)?.drivers ?? null;
    const location = (tracking as Tracking | null)?.location ?? null;
    return { ...trip, assigned, location, age: location ? minutesSince(location.at) : null };
  }));

  return (
    <>
      <AutoRefresh seconds={20} />
      <PageTitle title={nav("live")} text={t("intro")} action={<Link href="/live" className="button button-quiet">{t("refresh")}</Link>} />
      {trips.length === 0 ? <Empty>{t("empty")}</Empty> : (
        <ul className="grid gap-5 xl:grid-cols-2">
          {trips.map((trip) => {
            const { age } = trip;
            return (
              <li key={trip.id}>
                <Panel title={trip.reference} action={<Pill status={trip.status}>{booking(`status.${trip.status}`)}</Pill>}>
                  <p>{trip.pickup_location} → {trip.drop_location}</p>
                  <p className="text-sm text-muted">{trip.contact_name} · {trip.vehicle_name} · {show.time(trip.starts_at)}</p>
                  {trip.assigned && <p className="mt-2">{t("driver")}: {trip.assigned.full_name} · <a href={`tel:${trip.assigned.phone.replace(/[^\d+]/g, "")}`} className="link">{trip.assigned.phone}</a></p>}
                  <div className="mt-4 rounded-xl border border-line bg-black/15 p-3">
                    {trip.location ? (
                      <>
                        <p className={age !== null && age > 5 ? "text-[#ffcf99]" : "text-[#7be8a4]"}>{t(age !== null && age > 5 ? "stale" : "lastSeen", { minutes: age ?? 0 })}{trip.location.speed != null && ` · ${trip.location.speed} km/h`}</p>
                        <a href={`https://www.google.com/maps/search/?api=1&query=${trip.location.lat},${trip.location.lng}`} target="_blank" rel="noopener noreferrer" className="link text-sm">{t("openMap")}</a>
                      </>
                    ) : <p className="text-muted">{t("noLocation")}</p>}
                  </div>
                  <Link href={`/bookings/${trip.id}`} className="link mt-3 inline-block text-sm">{t("details")}</Link>
                </Panel>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
