import { getTranslations } from "next-intl/server";
import { driverMoveTrip } from "@/actions/bookings";
import { ActionButton } from "@/components/Form";
import { Details, Empty, PageTitle, Panel, Pill } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import { need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface Trip {
  id: string; reference: string; status: string; trip_type: string; pickup_location: string; drop_location: string; starts_at: string; ends_at: string;
  passenger_count: number; contact_name: string; contact_phone: string | null; requirements: string | null; vehicle_name: string; registration_number: string | null;
}

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("trips") };
}

/** A driver's own trips. The database function returns nothing that belongs to anyone else. */
export default async function TripsPage() {
  const account = await requireAccess("driver");
  const t = await getTranslations("booking");
  const trip = await getTranslations("trip");
  const show = await getShow();
  const supabase = await createClient();
  const all = need(await supabase.rpc("driver_trips")) as Trip[];
  const current = all.filter(({ status }) => status !== "trip_completed").reverse();
  const past = all.filter(({ status }) => status === "trip_completed");

  return (
    <>
      <PageTitle title={trip("title")} text={trip("hello", { name: account.name })} />
      {current.length === 0 ? <Empty>{trip("empty")}</Empty> : (
        <ul className="grid gap-6 xl:grid-cols-2">
          {current.map((item) => (
            <li key={item.id}>
              <Panel title={show.time(item.starts_at)} action={<Pill status={item.status}>{t(`status.${item.status}`)}</Pill>}>
                <Details rows={[
                  [t("reference"), item.reference],
                  [t("pickup"), item.pickup_location],
                  [t("drop"), item.drop_location],
                  [t(item.trip_type === "one_way" ? "expectedEnd" : "ends"), show.time(item.ends_at)],
                  [t("vehicle"), [item.vehicle_name, item.registration_number].filter(Boolean).join(" · ")],
                  [t("customer"), item.contact_name],
                  [t("phone"), item.contact_phone && <a href={`tel:${item.contact_phone.replace(/[^\d+]/g, "")}`} className="link">{item.contact_phone}</a>],
                  [t("passengers"), item.passenger_count],
                  [t("requirements"), item.requirements],
                ]} />
                <div className="mt-5">
                  {item.status === "driver_assigned"
                    ? <ActionButton action={driverMoveTrip} fields={{ booking: item.id, status: "trip_started" }} label={t("start")} tone="main" />
                    : <ActionButton action={driverMoveTrip} fields={{ booking: item.id, status: "trip_completed" }} label={t("complete")} tone="main" confirm={t("completeConfirm")} />}
                </div>
              </Panel>
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <Panel title={trip("past")} className="mt-6">
          <ul className="divide-y divide-line">
            {past.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-x-4 py-3">
                <span>{item.pickup_location} → {item.drop_location}</span>
                <span className="text-muted">{show.date(item.starts_at)} · {item.reference}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
