import { Clock, Mail, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountEnquiry } from "@/components/account/AccountEnquiry";
import { EnquiryHistory } from "@/components/account/EnquiryHistory";
import { PageTitle, Panel } from "@/components/account/Panel";
import { requireAccount } from "@/lib/auth";
import { getCompany } from "@/lib/content";
import { getEnquiries } from "@/lib/customer";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("travel.nav"))("support") };
}

export default async function TravelSupportPage() {
  const { profile } = await requireAccount("/dashboard/travels/support");
  const t = await getTranslations("travel.support");
  const dashboard = await getTranslations("dashboard");
  const [company, enquiries] = await Promise.all([getCompany(), getEnquiries(profile.id, "kalai-travels")]);
  // Only details the company has actually provided are shown.
  const ways = [
    company.phone && company.links.tel && { icon: Phone, label: t("call"), value: company.phone, href: company.links.tel },
    company.whatsapp && company.links.whatsapp && { icon: MessageCircle, label: t("whatsapp"), value: company.whatsapp, href: company.links.whatsapp },
    company.email && company.links.mail && { icon: Mail, label: t("email"), value: company.email, href: company.links.mail },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href: string }[];

  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-5">
          <AccountEnquiry defaultTopic="kalai-travels" person={{ name: profile.full_name, email: profile.email ?? "", phone: profile.phone ?? "" }} />
          <Panel title={dashboard("module.history")}>
            <EnquiryHistory enquiries={enquiries} />
          </Panel>
        </div>
        <Panel title={t("reach")}>
          {ways.length === 0 && !company.businessHours ? <p className="text-muted">{t("noDetails")}</p> : (
            <ul className="grid gap-3">
              {ways.map(({ icon: Icon, label, value, href }) => (
                <li key={label}>
                  <a href={href} className="flex items-center gap-3 rounded-xl border border-line bg-black/15 p-3.5 transition-colors hover:border-white/25">
                    <Icon aria-hidden="true" className="size-5 text-cyan" />
                    <span className="min-w-0"><span className="block text-sm text-muted">{label}</span><span className="block break-words font-medium">{value}</span></span>
                  </a>
                </li>
              ))}
              {company.businessHours && (
                <li className="flex items-center gap-3 p-3.5">
                  <Clock aria-hidden="true" className="size-5 text-cyan" />
                  <span><span className="block text-sm text-muted">{t("hours")}</span><span className="block">{company.businessHours}</span></span>
                </li>
              )}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
