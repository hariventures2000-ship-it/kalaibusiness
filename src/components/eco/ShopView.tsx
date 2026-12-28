import { ChevronLeft, ChevronRight, SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { SiteLink } from "@/components/ui/SiteLink";
import { getCategories, getFilterOptions, PAGE_SIZE, searchProducts } from "@/lib/eco/catalog";
import type { ShopQuery } from "@/lib/eco/types";
import { ProductCard } from "./ProductCard";
import { ShopFilters } from "./ShopFilters";

function pageHref(path: string, query: ShopQuery, page: number, fixed?: string) {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category && !fixed) params.set("category", query.category);
  if (query.min !== undefined) params.set("min", String(query.min));
  if (query.max !== undefined) params.set("max", String(query.max));
  if (query.inStock) params.set("stock", "1");
  if (query.onSale) params.set("sale", "1");
  if (query.material) params.set("material", query.material);
  if (query.type) params.set("type", query.type);
  if (query.sort && query.sort !== "featured") params.set("sort", query.sort);
  if (page > 1) params.set("page", String(page));
  return params.size ? `${path}?${params}` : path;
}

/** The product grid with search, filters, sorting and pages. Shared by the shop, a category and offers. */
export async function ShopView({ path, query, fixedCategory, heading }: { path: string; query: ShopQuery; fixedCategory?: string; heading: string }) {
  const t = await getTranslations("eco.shop");
  const effective = { ...query, category: fixedCategory ?? query.category };
  const [{ items, total }, categories, options] = await Promise.all([searchProducts(effective), getCategories(), getFilterOptions()]);
  const page = query.page ?? 1;
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="eco-container py-10 sm:py-14">
      <div className="mb-7">
        <h1 className="eco-display text-[clamp(2rem,1.5rem+2vw,3rem)] text-[var(--eco-forest)]">{query.q ? t("resultsFor", { query: query.q }) : heading}</h1>
        <p className="mt-2 text-muted" aria-live="polite">{t("count", { count: total })}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
          <ShopFilters query={query} categories={categories} materials={options.materials} types={options.types} fixedCategory={fixedCategory} />
          <div className="min-w-0">
            {items.length === 0 ? (
              <div className="eco-card grid justify-items-center gap-3 px-6 py-16 text-center">
                <SearchX aria-hidden="true" className="size-10 text-[var(--eco-sage)]" strokeWidth={1.4} />
                <h2 className="eco-display text-2xl text-[var(--eco-forest)]">{query.q ? t("noResultsFor", { query: query.q }) : t("noResults")}</h2>
                <p className="max-w-md text-muted">{t("noResultsText")}</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  <SiteLink href={path} className="eco-btn eco-btn-outline eco-btn-sm">{t("clear")}</SiteLink>
                  <SiteLink href="/businesses/kalai-eco-plates/bulk-orders" className="eco-btn eco-btn-primary eco-btn-sm">{t("askUs")}</SiteLink>
                </div>
              </div>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((product, index) => <li key={product.id} className="flex"><ProductCard product={product} priority={index < 3} /></li>)}
              </ul>
            )}
            {last > 1 && (
              <nav aria-label={t("pages")} className="mt-8 flex items-center justify-between gap-4">
                {page > 1 ? <SiteLink href={pageHref(path, query, page - 1, fixedCategory)} className="eco-btn eco-btn-outline eco-btn-sm"><ChevronLeft aria-hidden="true" className="size-4" /> {t("previous")}</SiteLink> : <span />}
                <span className="text-muted">{t("pageOf", { page, total: last })}</span>
                {page < last ? <SiteLink href={pageHref(path, query, page + 1, fixedCategory)} className="eco-btn eco-btn-outline eco-btn-sm">{t("next")} <ChevronRight aria-hidden="true" className="size-4" /></SiteLink> : <span />}
              </nav>
            )}
          </div>
      </div>
    </div>
  );
}
