import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BulkEnquiryForm } from "@/components/eco/Forms";
import { SiteLink } from "@/components/ui/SiteLink";
import type { Locale } from "@/i18n/routing";
import { getCompany } from "@/lib/content";
import { getStoreSettings } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/contact">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.pages.contact" });
  return pageMetadata(locale, t("title"), t("intro"), storePath("/contact"));
}

export default async function ContactPage() {
  const [t, company, settings] = await Promise.all([getTranslations("eco.pages.contact"), getCompany(), getStoreSettings()]);
  const phone = settings.support_phone || company.phone;
  const email = settings.support_email || company.email;
  const cards = [
    phone && { icon: Phone, label: t("phone"), value: phone, href: `tel:${phone.replace(/[^\d+]/g, "")}` },
    company.whatsapp && { icon: MessageCircle, label: "WhatsApp", value: company.whatsapp, href: `https://wa.me/${company.whatsapp.replace(/\D/g, "")}` },
    email && { icon: Mail, label: t("email"), value: email, href: `mailto:${email}` },
    company.address && { icon: MapPin, label: t("address"), value: company.address },
    company.businessHours && { icon: Clock, label: t("hours"), value: company.businessHours },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href?: string }[];
  return (
    <div className="eco-container py-10 sm:py-14">
      <header className="mb-8 max-w-3xl">
        <p className="eco-eyebrow mb-2">{t("eyebrow")}</p>
        <h1 className="eco-display text-[clamp(2rem,1.5rem+2vw,3rem)] text-[var(--eco-forest)]">{t("title")}</h1>
        <p className="mt-3 text-[1.08rem] text-muted">{t("intro")}</p>
      </header>
      <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="grid content-start gap-3">
          {cards.map(({ icon: Icon, label, value, href }) => (
            <div key={label} className="eco-card flex items-start gap-4 p-5">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]"><Icon aria-hidden="true" className="size-5" /></span>
              <div className="min-w-0"><p className="text-sm text-muted">{label}</p>
                {href ? <a href={href} className="font-medium break-words hover:underline" {...(href.startsWith("https") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{value}</a> : <p className="font-medium whitespace-pre-line">{value}</p>}
              </div>
            </div>
          ))}
          <div className="eco-card p-5">
            <p className="font-semibold">{t("orderHelp")}</p>
            <p className="mt-1 text-muted">{t("orderHelpText")}</p>
            <SiteLink href="/dashboard/eco-plates/orders" className="eco-btn eco-btn-outline eco-btn-sm mt-3">{t("myOrders")}</SiteLink>
          </div>
        </div>
        <div>
          <h2 className="eco-display mb-4 text-2xl text-[var(--eco-forest)]">{t("formTitle")}</h2>
          <BulkEnquiryForm />
        </div>
      </div>
    </div>
  );
}
