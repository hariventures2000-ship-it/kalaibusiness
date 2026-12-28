import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { adjustStock } from "@/actions/eco";
import { Form, Input, Select } from "@/components/Form";
import { Empty, Filters, PageTitle, Panel, Search, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { cleanSearch, isUuid, need, oneOf } from "@/lib/data";
import { stockReasons } from "@/lib/eco";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.tabs"))("inventory") };
}

interface Pack {
  id: string; sku: string; name: string; stock: number; low_stock_threshold: number; is_active: boolean;
  product: { id: string; name_en: string; status: string };
}
interface Movement {
  id: number; change: number; stock_after: number; reason: string; note: string | null; created_at: string;
  order: { id: string; number: string } | null; variant: { sku: string; name: string; product: { name_en: string } } | null;
}

/** Every stock change goes through here or through orders, and each one is kept in the history below. */
export default async function EcoInventory({ searchParams }: PageProps<"/eco/inventory">) {
  await requireOwner();
  const params = await searchParams;
  const showOnly = oneOf(params.show, ["low", "out"] as const);
  const variant = isUuid(params.variant) ? params.variant : undefined;
  const q = cleanSearch(params.q);
  const [t, show, supabase] = await Promise.all([getTranslations("eco"), getShow(), createClient()]);

  let packsQuery = supabase.from("eco_product_variants")
    .select("id, sku, name, stock, low_stock_threshold, is_active, product:eco_products!inner(id, name_en, status)")
    .neq("product.status", "archived").order("stock").limit(300);
  if (variant) packsQuery = packsQuery.eq("id", variant);
  if (showOnly === "out") packsQuery = packsQuery.eq("stock", 0);
  if (q) packsQuery = packsQuery.or(`sku.ilike.%${q}%,name.ilike.%${q}%`);
  let movesQuery = supabase.from("eco_inventory_movements")
    .select("id, change, stock_after, reason, note, created_at, order:eco_orders(id, number), variant:eco_product_variants(sku, name, product:eco_products(name_en))")
    .order("created_at", { ascending: false }).limit(variant ? 200 : 60);
  if (variant) movesQuery = movesQuery.eq("variant_id", variant);
  const [packsResult, movesResult] = await Promise.all([packsQuery, movesQuery]);
  let packs = need(packsResult) as unknown as Pack[];
  // "Low" compares two columns, so it is filtered here.
  if (showOnly === "low") packs = packs.filter((pack) => pack.stock <= pack.low_stock_threshold);
  const moves = need(movesResult) as unknown as Movement[];

  return (
    <>
      <PageTitle title={t("tabs.inventory")} text={t("inventory.text")} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Filters path="/eco/inventory" param="show" current={showOnly} keep={{ q: q || undefined }}
          options={[{ value: "low", label: t("inventory.low") }, { value: "out", label: t("inventory.out") }]} />
        <Search path="/eco/inventory" value={q} keep={{ show: showOnly }} />
      </div>
      {variant && <p className="mb-4 text-muted">{t("inventory.onePack")} <Link href="/eco/inventory" className="link">{t("inventory.allPacks")}</Link></p>}

      <Panel>
        {packs.length === 0 ? <Empty>{t("inventory.none")}</Empty> : (
          <Table head={[t("product.name"), t("variant.sku"), t("inventory.stock"), t("inventory.adjust")]}>
            {packs.map((pack) => (
              <tr key={pack.id}>
                <td><Link href={`/eco/products/${pack.product.id}`} className="link">{pack.product.name_en}</Link>
                  <span className="block text-sm text-muted">{pack.name}{!pack.is_active ? ` · ${t("variant.hidden")}` : ""}</span></td>
                <td className="font-mono text-sm"><Link href={`/eco/inventory?variant=${pack.id}`} className="link">{pack.sku}</Link></td>
                <td className={`text-lg font-semibold tabular-nums ${pack.stock === 0 ? "text-danger" : pack.stock <= pack.low_stock_threshold ? "text-[#ffcf99]" : ""}`}>
                  {show.count(pack.stock)}<span className="block text-sm font-normal text-muted">{t("inventory.alertAt", { count: pack.low_stock_threshold })}</span>
                </td>
                <td className="min-w-72">
                  <Form action={adjustStock} submit={t("inventory.apply")} tone="quiet" success={t("inventory.saved")} className="grid gap-2 sm:grid-cols-2">
                    <input type="hidden" name="variant_id" value={pack.id} />
                    <Input label={t("inventory.change")} name="change" type="number" step={1} required hint={t("inventory.changeHint")} />
                    <Select label={t("inventory.reason")} name="reason" defaultValue="restock" options={stockReasons.map((value) => ({ value, label: t(`inventory.reasons.${value}`) }))} />
                    <Input label={t("inventory.note")} name="note" maxLength={300} wide />
                  </Form>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel title={t("inventory.history")} className="mt-6">
        {moves.length === 0 ? <Empty>{t("inventory.noHistory")}</Empty> : (
          <Table head={[t("inventory.when"), t("product.name"), t("inventory.change"), t("inventory.after"), t("inventory.reason")]}>
            {moves.map((move) => (
              <tr key={move.id}>
                <td className="whitespace-nowrap">{show.time(move.created_at)}</td>
                <td>{move.variant?.product.name_en}<span className="block text-sm text-muted">{move.variant?.name} · {move.variant?.sku}</span></td>
                <td className={`font-semibold tabular-nums ${move.change > 0 ? "text-[#a5f3c1]" : "text-[#ffb3bb]"}`}>{move.change > 0 ? `+${move.change}` : move.change}</td>
                <td className="tabular-nums">{move.stock_after}</td>
                <td>{t(`inventory.reasons.${move.reason}`)}
                  {move.order && <Link href={`/eco/orders/${move.order.id}`} className="link block text-sm">{move.order.number}</Link>}
                  {move.note && <span className="block text-sm text-muted">{move.note}</span>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </>
  );
}
