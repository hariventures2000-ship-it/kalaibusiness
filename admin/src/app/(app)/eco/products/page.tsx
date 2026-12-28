import { Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import Link from "next/link";
import { Empty, Filters, PageTitle, Pages, Panel, Pill, Search, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { cleanSearch, need, oneOf, PAGE_SIZE, pageOf } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";
import { mediaUrl } from "@/lib/supabase/config";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.tabs"))("products") };
}

interface Row {
  id: string; name_en: string; slug: string; status: string; is_featured: boolean; updated_at: string;
  category: { name_en: string } | null;
  variants: { price: number; stock: number; is_active: boolean }[];
  images: { path: string; sort_order: number }[];
}

export default async function EcoProducts({ searchParams }: PageProps<"/eco/products">) {
  await requireOwner();
  const params = await searchParams;
  const status = oneOf(params.status, ["draft", "published", "archived"] as const);
  const category = typeof params.category === "string" && /^[0-9a-f-]{36}$/i.test(params.category) ? params.category : undefined;
  const q = cleanSearch(params.q);
  const page = pageOf(params.page);
  const [t, show, supabase] = await Promise.all([getTranslations("eco"), getShow(), createClient()]);

  let query = supabase.from("eco_products")
    .select("id, name_en, slug, status, is_featured, updated_at, category:eco_categories(name_en), variants:eco_product_variants(price, stock, is_active), images:eco_product_images(path, sort_order)", { count: "exact" })
    .order("updated_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  query = status ? query.eq("status", status) : query.neq("status", "archived");
  if (category) query = query.eq("category_id", category);
  if (q) query = query.or(`name_en.ilike.%${q}%,slug.ilike.%${q}%`);
  const [result, categories] = await Promise.all([query, supabase.from("eco_categories").select("id, name_en").order("sort_order")]);
  const rows = need(result) as unknown as Row[];
  const keep = { status, category, q: q || undefined };

  return (
    <>
      <PageTitle title={t("tabs.products")} text={t("product.listText")}
        action={<Link href="/eco/products/new" className="button"><Plus aria-hidden="true" className="size-4" /> {t("product.add")}</Link>} />
      <div className="mb-5 grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Filters path="/eco/products" param="status" current={status} keep={{ ...keep, status: undefined }}
            options={(["published", "draft", "archived"] as const).map((value) => ({ value, label: t(`product.statuses.${value}`) }))} />
          <Search path="/eco/products" value={q} keep={{ status, category }} />
        </div>
        {(categories.data?.length ?? 0) > 0 && (
          <Filters path="/eco/products" param="category" current={category} keep={{ ...keep, category: undefined }}
            options={(categories.data ?? []).map((row) => ({ value: row.id, label: row.name_en }))} />
        )}
      </div>
      <Panel>
        {rows.length === 0 ? <Empty>{q || status || category ? t("product.noMatch") : t("product.none")}</Empty> : (
          <Table head={[t("product.name"), t("product.category"), t("product.price"), t("inventory.stock"), t("product.status")]}>
            {rows.map((row) => {
              const active = row.variants.filter((variant) => variant.is_active);
              const prices = active.map((variant) => Number(variant.price));
              const stock = active.reduce((sum, variant) => sum + variant.stock, 0);
              const image = [...row.images].sort((a, b) => a.sort_order - b.sort_order)[0];
              return (
                <tr key={row.id}>
                  <td>
                    <Link href={`/eco/products/${row.id}`} className="flex items-center gap-3">
                      {image ? <Image src={mediaUrl(image.path)} alt="" width={48} height={48} className="size-12 shrink-0 rounded-lg object-cover" />
                        : <span aria-hidden="true" className="size-12 shrink-0 rounded-lg border border-dashed border-line" />}
                      <span className="min-w-0"><span className="link block">{row.name_en}</span>
                        <span className="block text-sm text-muted">{t("product.packs", { count: active.length })}{row.is_featured ? ` · ${t("product.featured")}` : ""}</span></span>
                    </Link>
                  </td>
                  <td>{row.category?.name_en ?? ""}</td>
                  <td className="whitespace-nowrap">{prices.length === 0 ? <span className="text-muted">{t("product.noPacks")}</span>
                    : Math.min(...prices) === Math.max(...prices) ? show.money(prices[0]) : `${show.money(Math.min(...prices))} – ${show.money(Math.max(...prices))}`}</td>
                  <td className={stock === 0 && active.length ? "font-semibold text-danger" : ""}>{show.count(stock)}</td>
                  <td><Pill status={row.status}>{t(`product.statuses.${row.status}`)}</Pill></td>
                </tr>
              );
            })}
          </Table>
        )}
        <Pages path="/eco/products" page={page} total={result.count ?? 0} size={PAGE_SIZE} keep={keep} />
      </Panel>
    </>
  );
}
