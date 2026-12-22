import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Details, PageTitle, Panel } from "@/components/ui";
import { businessNames, requireOwner } from "@/lib/access";
import { getDashboard } from "@/lib/dashboard";
import { getShow } from "@/lib/show";

const links = {
  "kalai-travels": [["bookings", "/bookings"], ["vehicles", "/vehicles"], ["drivers", "/drivers"], ["pricing", "/pricing"], ["live", "/live"]],
  "kalai-eco-plates": [["products", "/products"], ["pricing", "/pricing"]],
  "kalai-construction": [["services", "/services"], ["projects", "/projects"]],
} as const;

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("businesses") };
}

/** The three businesses side by side, with the way into each one's records. */
export default async function BusinessesPage() {
  await requireOwner();
  const t = await getTranslations("business");
  const nav = await getTranslations("nav");
  const show = await getShow();
  const { businesses } = await getDashboard();
  return (
    <>
      <PageTitle title={nav("businesses")} text={t("intro")} />
      <div className="grid gap-6 xl:grid-cols-3">
        {businesses.map((row) => (
          <Panel key={row.slug} title={businessNames[row.slug]}>
            <p className="mb-3 text-muted">{t(`about.${row.slug}`)}</p>
            <Details rows={[
              ...(row.slug === "kalai-travels"
                ? [[t("bookings"), show.count(row.bookings)], [t("revenue"), show.money(row.net)]] as [string, string][]
                : [[t("quotesAccepted"), show.money(row.accepted_value)]] as [string, string][]),
              [t("enquiries"), show.count(row.enquiries)],
              [t("openEnquiries"), show.count(row.open_enquiries)],
              [t("offerings"), show.count(row.offerings)],
            ]} />
            <div className="mt-5 flex flex-wrap gap-2">
              {links[row.slug].map(([key, href]) => <Link key={key} href={href} className="button button-quiet">{nav(key)}</Link>)}
              <Link href={`/enquiries?business=${row.slug}`} className="button button-quiet">{nav("enquiries")}</Link>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}
