import { Mail, MapPin, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { CreatedBy } from "@/components/ui/CreatedBy";
import { SiteLink } from "@/components/ui/SiteLink";
import { getCompany } from "@/lib/content";
import { getCategories, getStoreSettings } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { NewsletterForm } from "./Forms";
import { StoreLogo } from "./StoreHeader";

export async function StoreFooter() {
  const [t, company, settings, categories] = await Promise.all([getTranslations("eco.footer"), getCompany(), getStoreSettings(), getCategories()]);
  const phone = settings.support_phone || company.phone;
  const email = settings.support_email || company.email;
  const socials = Object.entries(company.social ?? {}).filter(([, url]) => typeof url === "string" && url.startsWith("https://"));
  const column = "grid content-start gap-2.5 text-[0.95rem] text-white/75";
  const link = "w-fit hover:text-white hover:underline underline-offset-4";

  return (
    <footer className="eco-no-print mt-20 bg-[var(--eco-forest-deep)] pb-24 text-white sm:pb-0">
      <div className="eco-container grid gap-10 border-b border-white/10 py-14 lg:grid-cols-[1.3fr_1fr]">
        <div className="max-w-lg">
          <p className="eco-display text-[1.9rem] text-[var(--eco-beige)]">{t("newsletterTitle")}</p>
          <p className="mt-2 text-white/70">{t("newsletterText")}</p>
        </div>
        <NewsletterForm dark />
      </div>
      <div className="eco-container grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="grid content-start gap-4">
          <StoreLogo light />
          <p className="max-w-sm text-[0.95rem] text-white/70">{t("about")}</p>
          <ul className="grid gap-2 text-[0.95rem] text-white/75">
            {phone && <li><a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={`${link} inline-flex items-center gap-2`}><Phone aria-hidden="true" className="size-4" /> {phone}</a></li>}
            {email && <li><a href={`mailto:${email}`} className={`${link} inline-flex items-center gap-2`}><Mail aria-hidden="true" className="size-4" /> {email}</a></li>}
            {company.address && <li className="inline-flex items-start gap-2"><MapPin aria-hidden="true" className="mt-1 size-4 shrink-0" /> {company.address}</li>}
          </ul>
        </div>
        <nav aria-label={t("categories")} className={column}>
          <h2 className="mb-1 font-semibold text-white">{t("categories")}</h2>
          {categories.filter((c) => !c.parent_id).slice(0, 8).map((category) => (
            <SiteLink key={category.id} href={storePath(`/category/${category.slug}`)} className={link}>{category.name_en}</SiteLink>
          ))}
          <SiteLink href={storePath("/shop")} className={link}>{t("allProducts")}</SiteLink>
        </nav>
        <nav aria-label={t("support")} className={column}>
          <h2 className="mb-1 font-semibold text-white">{t("support")}</h2>
          <SiteLink href="/dashboard/eco-plates" className={link}>{t("myAccount")}</SiteLink>
          <SiteLink href="/dashboard/eco-plates/orders" className={link}>{t("trackOrder")}</SiteLink>
          <SiteLink href={storePath("/bulk-orders")} className={link}>{t("bulk")}</SiteLink>
          <SiteLink href={storePath("/faq")} className={link}>{t("faq")}</SiteLink>
          <SiteLink href={storePath("/contact")} className={link}>{t("contact")}</SiteLink>
        </nav>
        <nav aria-label={t("policies")} className={column}>
          <h2 className="mb-1 font-semibold text-white">{t("policies")}</h2>
          <SiteLink href={storePath("/shipping-policy")} className={link}>{t("shipping")}</SiteLink>
          <SiteLink href={storePath("/returns")} className={link}>{t("returns")}</SiteLink>
          <SiteLink href="/privacy-policy" className={link}>{t("privacy")}</SiteLink>
          <SiteLink href="/terms" className={link}>{t("terms")}</SiteLink>
          <SiteLink href={storePath("/about")} className={link}>{t("aboutUs")}</SiteLink>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="eco-container flex flex-wrap items-center justify-between gap-4 py-6 text-sm text-white/60">
          <p>© {new Date().getFullYear()} Kalai Agency. {t("rights")}</p>
          <p className="flex flex-wrap items-center gap-2">
            <span>{t("payWith")}</span>
            {[settings.online_payment_enabled && "UPI", settings.online_payment_enabled && "Cards", settings.online_payment_enabled && "Net banking", settings.cod_enabled && t("cod")]
              .filter(Boolean).map((label) => <span key={String(label)} className="rounded-md border border-white/15 px-2 py-0.5 text-white/75">{label}</span>)}
          </p>
          {socials.length > 0 && (
            <ul className="flex gap-3">
              {socials.map(([platform, url]) => (
                <li key={platform}><a href={url as string} rel="noopener noreferrer" target="_blank" className="capitalize hover:text-white">{platform}</a></li>
              ))}
            </ul>
          )}
          <SiteLink href="/" className="hover:text-white">{t("agency")}</SiteLink>
        </div>
        <div className="eco-container flex justify-center pb-6"><CreatedBy label={t("createdBy")} className="text-white/60" /></div>
      </div>
    </footer>
  );
}
