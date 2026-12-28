import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { ShopView } from "@/components/eco/ShopView";
import { SiteLink } from "@/components/ui/SiteLink";
import type { Locale } from "@/i18n/routing";
import { getBanners, readShopQuery } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";
import { mediaUrl } from "@/lib/supabase/config";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/offers">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.offers" });
  return pageMetadata(locale, t("title"), t("text"), storePath("/offers"));
}

export default async function OffersPage({ searchParams }: PageProps<"/[locale]/businesses/kalai-eco-plates/offers">) {
  const [t, banners] = await Promise.all([getTranslations("eco.offers"), getBanners()]);
  const offers = banners.filter((banner) => banner.placement === "offer");
  return (
    <>
      {offers.length > 0 && (
        <section className="eco-container pt-10">
          <ul className="grid gap-4 md:grid-cols-2">
            {offers.map((banner) => (
              <li key={banner.id} className="relative isolate overflow-hidden rounded-[1.5rem] bg-[var(--eco-forest)] p-7 text-white sm:p-9">
                {banner.image_path && <Image src={mediaUrl(banner.image_path)} alt="" fill sizes="(min-width: 768px) 40rem, 100vw" className="-z-10 object-cover opacity-35" />}
                <p className="eco-display text-[1.7rem] text-[var(--eco-beige)]">{banner.title}</p>
                {banner.subtitle && <p className="mt-2 max-w-md text-white/85">{banner.subtitle}</p>}
                {banner.link_url && <SiteLink href={banner.link_url} className="eco-btn eco-btn-light eco-btn-sm mt-5">{banner.button_label ?? t("shop")}</SiteLink>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ShopView path={storePath("/offers")} query={{ ...readShopQuery(await searchParams), onSale: true }} heading={t("title")} />
    </>
  );
}
