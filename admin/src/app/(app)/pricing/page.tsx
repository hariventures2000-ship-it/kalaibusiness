import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { saveCharges } from "@/actions/settings";
import { Form, Input } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { businessNames, getBusiness, requireOwner, type BusinessSlug } from "@/lib/access";
import { need } from "@/lib/data";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";

interface Vehicle { id: string; name: string; vehicle_pricing: { model: string; rate: number; minimum_charge: number; included_km_per_day: number | null; driver_allowance_per_day: number; is_active: boolean } | null }

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("pricing") };
}

/** Every price in one place. Vehicle prices are edited on the vehicle, product prices on the product. */
export default async function PricingPage() {
  await requireOwner();
  const business = await getBusiness();
  const t = await getTranslations("pricing");
  const vehicle = await getTranslations("vehicle");
  const settings = await getTranslations("settings");
  const common = await getTranslations("common");
  const nav = await getTranslations("nav");
  const show = await getShow();
  const supabase = await createClient();
  const trips = !business || business === "kalai-travels";
  let offerings = supabase.from("business_services").select("id, name_en, kind, business_slug, price, price_unit, price_note").order("business_slug").order("sort_order");
  if (business) offerings = offerings.eq("business_slug", business);
  const [vehicles, items, company] = await Promise.all([
    trips ? supabase.from("vehicles").select("id, name, vehicle_pricing(model, rate, minimum_charge, included_km_per_day, driver_allowance_per_day, is_active)").is("archived_at", null).order("name").then(need) : [],
    offerings.then(need),
    supabase.from("company_settings").select("tax_percent, tax_label, cancellation_fee_percent").single().then(need),
  ]);
  return (
    <>
      <PageTitle title={nav("pricing")} text={t("intro")} />
      <div className="grid gap-6">
        {trips && (
          <Panel title={t("vehicles")}>
            {vehicles.length === 0 ? <Empty>{vehicle("emptyFleet")}</Empty> : (
              <Table head={[vehicle("name"), vehicle("rate"), vehicle("minimum"), vehicle("includedKm"), vehicle("allowance"), common("status")]}>
                {(vehicles as unknown as Vehicle[]).map(({ id, name, vehicle_pricing: price }) => (
                  <tr key={id}>
                    <td><Link href={`/vehicles/${id}#pricing`} className="link">{name}</Link></td>
                    <td className="whitespace-nowrap">{price ? `${show.money(price.rate)} ${vehicle(`units.${price.model}`)}` : "–"}</td>
                    <td>{price ? show.money(price.minimum_charge) : "–"}</td>
                    <td>{price?.included_km_per_day ?? "–"}{Number(price?.included_km_per_day) > 400 && price?.model === "per_km" && <span className="block text-sm text-[#ffcf99]">{t("highKm")}</span>}</td>
                    <td>{price ? show.money(price.driver_allowance_per_day) : "–"}</td>
                    <td><Pill status={price?.is_active ? "active" : "inactive"}>{price?.is_active ? common("active") : vehicle("noPrice")}</Pill></td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        )}
        {trips && (
          <Panel title={t("charges")}>
            <p className="mb-5 text-muted">{t("chargesText")}</p>
            <Form action={saveCharges} submit={common("save")} className="grid gap-4 sm:grid-cols-3">
              <Input label={settings("taxPercent")} name="tax_percent" inputMode="decimal" hint={settings("taxPercentHint")} defaultValue={String(company.tax_percent ?? 0)} />
              <Input label={settings("taxLabel")} name="tax_label" maxLength={20} defaultValue={company.tax_label || "GST"} />
              <Input label={settings("cancelFee")} name="cancellation_fee_percent" inputMode="decimal" hint={settings("cancelFeeHint")} defaultValue={String(company.cancellation_fee_percent ?? 0)} />
            </Form>
          </Panel>
        )}
        <Panel title={t("offerings")}>
          {items.length === 0 ? <Empty>{t("offeringsEmpty")}</Empty> : (
            <Table head={[t("name"), t("business"), t("price"), t("text")]}>
              {items.map((item) => (
                <tr key={item.id}>
                  <td><Link href={item.kind === "product" ? "/products" : "/services"} className="link">{item.name_en}</Link></td>
                  <td>{businessNames[item.business_slug as BusinessSlug]}</td>
                  <td>{item.price !== null ? `${show.money(item.price)}${item.price_unit ? ` / ${item.price_unit}` : ""}` : "–"}</td>
                  <td className="text-muted">{item.price_note ?? "–"}</td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
