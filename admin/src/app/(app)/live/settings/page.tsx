import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { saveTrackingSettings } from "@/actions/tracking";
import { Checkbox, Form, Input } from "@/components/Form";
import { travelsOnly } from "@/components/TravelsOnly";
import { Empty, PageTitle, Panel, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("live"))("settingsTitle") };
}

type Settings = Record<string, number | boolean>;
type Access = { id: number; action: string; created_at: string; booking_id: string | null; viewer: { full_name: string | null; email: string | null } | null;
  driver: { full_name: string } | null; booking: { reference: string } | null };
type Device = { id: string; platform: string; device_name: string | null; registered_at: string; last_seen_at: string | null; active: boolean; driver: { full_name: string } | null };

/** How tracking behaves, who looked at location data, and which phones are registered. */
export default async function TrackingSettingsPage() {
  await requireOwner();
  const t = await getTranslations("live");
  const other = await travelsOnly(t("settingsTitle"));
  if (other) return other;
  const show = await getShow();
  const supabase = await createClient();
  const [{ data: settings }, { data: access }, { data: devices }] = await Promise.all([
    supabase.from("tracking_settings").select("*").maybeSingle(),
    supabase.from("tracking_access_log")
      .select("id, action, created_at, booking_id, viewer:profiles!tracking_access_log_viewer_id_fkey(full_name, email), driver:drivers(full_name), booking:bookings(reference)")
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("driver_devices").select("id, platform, device_name, registered_at, last_seen_at, active, driver:drivers(full_name)")
      .order("last_seen_at", { ascending: false, nullsFirst: false }).limit(50),
  ]);
  const s = (settings ?? {}) as Settings;
  const value = (key: string) => (s[key] == null ? "" : String(s[key]));
  const number = (key: string, wide = false) => (
    <Input label={t(`fields.${key}`)} name={key} inputMode="numeric" hint={t(`hints.${key}`)} defaultValue={value(key)} wide={wide} />
  );

  return (
    <>
      <PageTitle title={t("settingsTitle")} text={t("settingsText")} action={<Link href="/live" className="button button-quiet">{t("backToMap")}</Link>} />
      <div className="grid gap-6">
        <Panel title={t("settingsForm")}>
          <Form action={saveTrackingSettings} submit={t("save")} success={t("saved")}>
            <div className="sm:col-span-2"><Checkbox label={t("fields.tracking_enabled")} name="tracking_enabled" defaultChecked={s.tracking_enabled !== false} hint={t("hints.tracking_enabled")} /></div>
            {number("active_trip_interval_seconds")}
            {number("duty_interval_seconds")}
            {number("min_move_metres")}
            {number("customer_visibility_minutes")}
            {number("fresh_seconds")}
            {number("stale_seconds")}
            {number("offline_seconds")}
            {number("accept_alert_minutes")}
            {number("arrival_radius_metres")}
            {number("retention_days")}
          </Form>
        </Panel>

        <Panel title={t("devicesTitle")}>
          <p className="mb-4 text-sm text-muted">{t("devicesText")}</p>
          {devices?.length ? (
            <Table head={[t("driver"), t("device"), t("registered"), t("lastSeen"), t("deviceState")]}>
              {(devices as unknown as Device[]).map((device) => (
                <tr key={device.id}>
                  <td>{device.driver?.full_name ?? "—"}</td>
                  <td>{t(`platforms.${device.platform}`)}{device.device_name ? <span className="block max-w-[18rem] truncate text-sm text-muted">{device.device_name}</span> : null}</td>
                  <td>{show.time(device.registered_at)}</td>
                  <td>{device.last_seen_at ? show.time(device.last_seen_at) : "—"}</td>
                  <td>{device.active ? t("deviceActive") : t("deviceRetired")}</td>
                </tr>
              ))}
            </Table>
          ) : <Empty>{t("noDevices")}</Empty>}
        </Panel>

        <Panel title={t("accessTitle")}>
          <p className="mb-4 text-sm text-muted">{t("accessText")}</p>
          {access?.length ? (
            <Table head={[t("when"), t("who"), t("what"), t("about")]}>
              {(access as unknown as Access[]).map((row) => (
                <tr key={row.id}>
                  <td>{show.time(row.created_at)}</td>
                  <td>{row.viewer?.full_name || row.viewer?.email || "—"}</td>
                  <td>{t(`accessActions.${row.action}`)}</td>
                  <td>{[row.driver?.full_name, row.booking?.reference].filter(Boolean).join(" · ") || "—"}</td>
                </tr>
              ))}
            </Table>
          ) : <Empty>{t("noAccess")}</Empty>}
        </Panel>

        <Panel title={t("trackersTitle")}>
          <p className="text-sm text-muted">{t("trackersText")}</p>
        </Panel>
      </div>
    </>
  );
}
