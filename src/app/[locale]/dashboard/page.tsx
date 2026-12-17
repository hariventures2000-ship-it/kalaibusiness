import { ArrowRight } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import Image from "next/image";
import type { CSSProperties } from "react";
import { Empty, PageTitle, Panel, StatusPill } from "@/components/account/Panel";
import { SiteLink } from "@/components/ui/SiteLink";
import { businesses, type BusinessSlug } from "@/data/businesses";
import { requireAccount } from "@/lib/auth";
import { getBookings, getEnquiries } from "@/lib/customer";

const modules: Record<BusinessSlug, string> = {
  "kalai-travels": "/dashboard/travels",
  "kalai-eco-plates": "/dashboard/eco-plates",
  "kalai-construction": "/dashboard/construction",
};

export default async function DashboardPage() {
  const { profile, role } = await requireAccount("/dashboard");
  const t = await getTranslations("dashboard");
  const booking = await getTranslations("booking");
  const format = await getFormatter();
  const [bookings, enquiries] = await Promise.all([getBookings(profile.id, 6), getEnquiries(profile.id, undefined, 6)]);

  const recent = [
    ...bookings.map((item) => ({
      id: item.id, date: item.created_at, status: item.status, statusLabel: booking(`status.${item.status}`),
      title: t("bookingItem", { reference: item.reference }), detail: booking("review.routeValue", { pickup: item.pickup_location, drop: item.drop_location }),
      href: `/dashboard/travels/${item.reference}`,
    })),
    ...enquiries.map((item) => ({
      id: item.id, date: item.created_at, status: item.status, statusLabel: t(`enquiryStatus.${item.status}`),
      title: t("enquiryTo", { subject: item.subject }), detail: "",
      href: item.business_slug && item.business_slug !== "kalai-travels" ? modules[item.business_slug] : "/dashboard/help",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  return (
    <>
      <PageTitle title={profile.full_name ? t("welcome", { name: profile.full_name }) : t("welcomePlain")} text={t("welcomeText")} />
      {role !== "CUSTOMER" && <p className="mb-6 rounded-2xl border border-cyan/40 bg-cyan/10 p-4">{t("staff")}</p>}
      <ul className="grid gap-4 sm:grid-cols-3">
        {businesses.map(({ slug, name, icon: Icon, accent, paneImage }) => (
          <li key={slug} style={{ "--accent": accent } as CSSProperties}>
            <SiteLink href={modules[slug]} className="group relative flex h-full min-h-60 flex-col justify-end overflow-hidden rounded-3xl p-5">
              <Image src={paneImage} alt="" fill placeholder="blur" sizes="(min-width: 64rem) 20rem, (min-width: 40rem) 33vw, 100vw" className="object-cover transition-transform duration-1000 ease-out-soft group-hover:scale-106" />
              <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-ink via-ink/75 to-ink/15" />
              <span className="relative">
                <Icon aria-hidden="true" className="size-7 text-accent" />
                <span className="card-title mt-3 block text-xl">{name}</span>
                <span className="mt-1 block text-[#d5d8ea]">{t(`cards.${slug}`)}</span>
                <span className="mt-3 inline-flex items-center gap-2 font-semibold text-accent">
                  {t("open", { name: name.replace("Kalai ", "") })}
                  <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-300 group-hover:translate-x-1.5" />
                </span>
              </span>
            </SiteLink>
          </li>
        ))}
      </ul>
      <Panel title={t("recent")} className="mt-6">
        {recent.length === 0 ? <Empty>{t("recentEmpty")}</Empty> : (
          <ul className="divide-y divide-line">
            {recent.map(({ id, href, title, detail, date, status, statusLabel }) => (
              <li key={id}>
                <SiteLink href={href} className="group flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4">
                  <span className="min-w-0">
                    <span className="block font-semibold break-words group-hover:text-cyan">{title}</span>
                    <span className="block text-[0.95rem] break-words text-muted">
                      {[detail, format.dateTime(new Date(date), { dateStyle: "medium" })].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <StatusPill status={status}>{statusLabel}</StatusPill>
                </SiteLink>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
