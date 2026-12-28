"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { SORTS, type Category, type ShopQuery } from "@/lib/eco/types";

interface Props {
  query: ShopQuery;
  categories: Category[];
  materials: string[];
  types: string[];
  /** Set on a category's own page, where the category is fixed. */
  fixedCategory?: string;
}

/** Turns the filter form into an address, so every result can be shared and bookmarked. */
function toSearch(form: HTMLFormElement, fixed?: string): string {
  const data = new FormData(form);
  const params = new URLSearchParams();
  for (const key of ["q", "category", "min", "max", "material", "type", "sort"]) {
    const value = String(data.get(key) ?? "").trim();
    if (value && !(key === "category" && fixed) && !(key === "sort" && value === "featured")) params.set(key, value);
  }
  if (data.get("stock")) params.set("stock", "1");
  if (data.get("sale")) params.set("sale", "1");
  return params.size ? `?${params}` : "";
}

export function ShopFilters({ query, categories, materials, types, fixedCategory }: Props) {
  const t = useTranslations("eco.shop");
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Close the mobile panel once new results arrive.
  const queryKey = JSON.stringify(query);
  const [shownFor, setShownFor] = useState(queryKey);
  if (shownFor !== queryKey) {
    setShownFor(queryKey);
    setOpen(false);
  }

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    router.push(`${pathname}${toSearch(event.currentTarget, fixedCategory)}`);
  };
  const auto = (event: FormEvent<HTMLFormElement>) => {
    // Choices apply at once; typed amounts wait for the button.
    const target = event.target as HTMLInputElement;
    if (target.type === "checkbox" || target.tagName === "SELECT" || target.type === "radio") router.push(`${pathname}${toSearch(event.currentTarget, fixedCategory)}`);
  };
  const active = [query.q, !fixedCategory && query.category, query.min, query.max, query.inStock, query.onSale, query.material, query.type].filter(Boolean).length;

  const fields = (
    <>
      {query.q && <input type="hidden" name="q" value={query.q} />}
      {!fixedCategory && (
        <fieldset>
          <legend className="mb-2 font-semibold">{t("category")}</legend>
          <div className="grid gap-1">
            {[{ slug: "", name_en: t("allCategories"), id: "all", parent_id: null }, ...categories].map((category) => (
              <label key={category.id} className={`flex min-h-9 cursor-pointer items-center gap-2.5 ${category.parent_id ? "pl-6 text-[0.93rem]" : ""}`}>
                <input type="radio" name="category" value={category.slug} defaultChecked={(query.category ?? "") === category.slug} className="size-4 accent-[var(--eco-forest)]" />
                {category.name_en}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="mb-2 font-semibold">{t("price")}</legend>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="eco-min">{t("min")}</label>
          <input id="eco-min" name="min" type="number" min={0} inputMode="numeric" defaultValue={query.min ?? ""} placeholder={t("min")} className="eco-field !min-h-10" />
          <span aria-hidden="true">–</span>
          <label className="sr-only" htmlFor="eco-max">{t("max")}</label>
          <input id="eco-max" name="max" type="number" min={0} inputMode="numeric" defaultValue={query.max ?? ""} placeholder={t("max")} className="eco-field !min-h-10" />
        </div>
      </fieldset>
      <fieldset className="grid gap-1">
        <legend className="mb-2 font-semibold">{t("availability")}</legend>
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5"><input type="checkbox" name="stock" defaultChecked={query.inStock} className="size-4 accent-[var(--eco-forest)]" /> {t("inStockOnly")}</label>
        <label className="flex min-h-9 cursor-pointer items-center gap-2.5"><input type="checkbox" name="sale" defaultChecked={query.onSale} className="size-4 accent-[var(--eco-forest)]" /> {t("onSale")}</label>
      </fieldset>
      {materials.length > 0 && (
        <div>
          <label htmlFor="eco-material" className="mb-2 block font-semibold">{t("material")}</label>
          <select id="eco-material" name="material" defaultValue={query.material ?? ""} className="eco-field">
            <option value="">{t("any")}</option>
            {materials.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      )}
      {types.length > 0 && (
        <div>
          <label htmlFor="eco-type" className="mb-2 block font-semibold">{t("type")}</label>
          <select id="eco-type" name="type" defaultValue={query.type ?? ""} className="eco-field">
            <option value="">{t("any")}</option>
            {types.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      )}
      <input type="hidden" name="sort" value={query.sort ?? "featured"} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="eco-btn eco-btn-primary eco-btn-sm">{t("apply")}</button>
        {active > 0 && <button type="button" onClick={() => router.push(pathname)} className="eco-btn eco-btn-ghost eco-btn-sm">{t("clear")}</button>}
      </div>
    </>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 lg:col-span-2">
        <button type="button" onClick={() => setOpen(true)} className="eco-btn eco-btn-outline eco-btn-sm lg:hidden">
          <SlidersHorizontal aria-hidden="true" className="size-4" /> {t("filters")}{active > 0 && ` (${active})`}
        </button>
        <form onChange={auto} onSubmit={apply} className="ml-auto flex items-center gap-2">
          {[...["q", "min", "max", "material", "type"].map((key) => [key, String((query as Record<string, unknown>)[key] ?? "")]),
            ...(!fixedCategory && query.category ? [["category", query.category]] : [])]
            .filter(([, value]) => value).map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
          {query.inStock && <input type="hidden" name="stock" value="1" />}
          {query.onSale && <input type="hidden" name="sale" value="1" />}
          <label htmlFor="eco-sort" className="text-sm text-muted max-sm:sr-only">{t("sortBy")}</label>
          <select id="eco-sort" name="sort" defaultValue={query.sort ?? "featured"} className="eco-field !min-h-10 !w-auto !rounded-full !py-1.5">
            {SORTS.map((sort) => <option key={sort} value={sort}>{t(`sorts.${sort}`)}</option>)}
          </select>
        </form>
      </div>

      <aside aria-label={t("filters")} className="max-lg:hidden">
        <form onChange={auto} onSubmit={apply} className="eco-card sticky top-24 grid gap-6 p-5">{fields}</form>
      </aside>

      {open && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label={t("filters")}>
          <div aria-hidden="true" onClick={() => setOpen(false)} className="absolute inset-0 bg-[rgb(20_42_29/0.5)]" />
          <form onSubmit={apply} className="eco-rise absolute inset-x-0 bottom-0 grid max-h-[85svh] gap-6 overflow-y-auto rounded-t-[1.5rem] bg-[var(--eco-paper)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between">
              <p className="eco-display text-xl">{t("filters")}</p>
              <button type="button" onClick={() => setOpen(false)} aria-label={t("close")} className="eco-icon-btn"><X aria-hidden="true" className="size-5" /></button>
            </div>
            {fields}
          </form>
        </div>
      )}
    </>
  );
}
