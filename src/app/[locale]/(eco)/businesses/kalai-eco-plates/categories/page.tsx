import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import arecaPhoto from "@/assets/images/eco-areca-palm.jpg";
import { ProductImage } from "@/components/eco/Bits";
import { SiteLink } from "@/components/ui/SiteLink";
import type { Locale } from "@/i18n/routing";
import { getCategories } from "@/lib/eco/catalog";
import { storePath } from "@/lib/eco/types";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/businesses/kalai-eco-plates/categories">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  const t = await getTranslations({ locale, namespace: "eco.categories" });
  return pageMetadata(locale, t("title"), t("text"), storePath("/categories"));
}

export default async function CategoriesPage() {
  const [t, locale, categories] = await Promise.all([getTranslations("eco.categories"), getLocale(), getCategories()]);
  const top = categories.filter((category) => !category.parent_id);
  const local = (category: (typeof categories)[number]) => (locale === "ta" && category.name_ta ? category.name_ta : category.name_en);
  return (
    <div className="eco-container py-10 sm:py-14">
      <h1 className="eco-display text-[clamp(2rem,1.5rem+2vw,3rem)] text-[var(--eco-forest)]">{t("title")}</h1>
      <p className="mt-2 max-w-2xl text-muted">{t("text")}</p>
      {top.length === 0 ? <p className="eco-card mt-8 p-8 text-center text-muted">{t("empty")}</p> : (
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {top.map((category) => {
            const children = categories.filter((child) => child.parent_id === category.id);
            return (
              <li key={category.id} className="eco-card eco-product overflow-hidden">
                <SiteLink href={storePath(`/category/${category.slug}`)} className="group block">
                  <span className="relative block aspect-[16/10] overflow-hidden bg-[var(--eco-beige)]">
                    {category.image_path ? <ProductImage path={category.image_path} alt="" sizes="(min-width: 1024px) 26rem, 92vw" />
                      : category.slug === "areca-leaf-plates" ? <Image src={arecaPhoto} alt="" fill placeholder="blur" sizes="(min-width: 1024px) 26rem, 92vw" className="object-cover" />
                      : <ProductImage path={null} alt="" sizes="1px" />}
                  </span>
                  <span className="block p-5">
                    <span className="eco-display flex items-center justify-between gap-2 text-[1.4rem] text-[var(--eco-forest)]">
                      {local(category)} <ArrowRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-1" />
                    </span>
                    {category.description && <span className="mt-1.5 block text-[0.95rem] text-muted">{category.description}</span>}
                  </span>
                </SiteLink>
                {children.length > 0 && (
                  <ul className="flex flex-wrap gap-2 px-5 pb-5">
                    {children.map((child) => <li key={child.id}><SiteLink href={storePath(`/category/${child.slug}`)} className="eco-chip">{local(child)}</SiteLink></li>)}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
