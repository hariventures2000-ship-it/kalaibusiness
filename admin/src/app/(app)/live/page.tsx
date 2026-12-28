import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import Link from "next/link";
import { liveSnapshot } from "@/actions/tracking";
import { LiveTracking } from "@/components/LiveTracking";
import { travelsOnly } from "@/components/TravelsOnly";
import { PageTitle, Panel } from "@/components/ui";
import { requireOwner } from "@/lib/access";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("live") };
}

/** Live tracking: every approved driver on a map, with alerts, filters and each driver's details. */
export default async function LivePage() {
  await requireOwner();
  const nav = await getTranslations("nav");
  const t = await getTranslations("live");
  const other = await travelsOnly(nav("live"));
  if (other) return other;
  const [result, messages] = await Promise.all([liveSnapshot(true), getMessages()]);
  const { common, errors, live, booking } = messages as Record<string, Record<string, unknown>>;
  return (
    <>
      <PageTitle title={nav("live")} text={t("intro")} action={<Link href="/live/settings" className="button button-quiet">{t("settingsLink")}</Link>} />
      {result.ok ? (
        <NextIntlClientProvider messages={{ common, errors, live, booking: { status: booking.status } }}>
          <LiveTracking initial={result.snapshot} initialPhotos={result.photos ?? {}} />
        </NextIntlClientProvider>
      ) : <Panel><p className="text-[#ff8a96]">{t("unavailable")}</p></Panel>}
    </>
  );
}
