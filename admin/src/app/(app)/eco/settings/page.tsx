import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { deleteBanner, deletePincode, removeHeroImage, saveBanner, savePincode, saveStoreSettings, uploadBannerImage, uploadHeroImage } from "@/actions/eco";
import { ActionButton, Area, Checkbox, Form, Input, Select, UploadButton } from "@/components/Form";
import { Empty, PageTitle, Panel, Pill, Table } from "@/components/ui";
import { requireOwner } from "@/lib/access";
import { need } from "@/lib/data";
import { isRazorpayConfigured } from "@/lib/razorpay";
import { getShow } from "@/lib/show";
import { createClient } from "@/lib/supabase/server";
import { mediaUrl } from "@/lib/supabase/config";

export async function generateMetadata() {
  return { title: (await getTranslations("eco.tabs"))("settings") };
}

interface Banner {
  id: string; placement: "hero" | "offer"; title: string; subtitle: string | null; image_path: string | null; link_url: string | null;
  button_label: string | null; is_published: boolean; sort_order: number; starts_at: string | null; ends_at: string | null;
}

const local = (value: string | null) => (value ? new Date(new Date(value).getTime() + 5.5 * 3600_000).toISOString().slice(0, 16) : "");
const text = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

export default async function EcoSettings() {
  await requireOwner();
  const [t, common, show, supabase] = await Promise.all([getTranslations("eco.settings"), getTranslations("common"), getShow(), createClient()]);
  const [settingsResult, pincodesResult, bannersResult] = await Promise.all([
    supabase.from("eco_store_settings").select("*").eq("id", true).single(),
    supabase.from("eco_pincodes").select("*").order("pincode").limit(1000),
    supabase.from("eco_banners").select("*").order("placement").order("sort_order"),
  ]);
  const s = need(settingsResult);
  const pincodes = need(pincodesResult);
  const banners = need(bannersResult) as Banner[];

  const bannerFields = (row?: Banner) => (
    <>
      {row && <input type="hidden" name="id" value={row.id} />}
      <Select label={t("banner.placement")} name="placement" defaultValue={row?.placement ?? "offer"} options={[{ value: "hero", label: t("banner.hero") }, { value: "offer", label: t("banner.offer") }]} />
      <Input label={t("banner.title")} name="title" required maxLength={120} defaultValue={row?.title} />
      <Area label={t("banner.subtitle")} name="subtitle" rows={2} maxLength={300} defaultValue={row?.subtitle ?? ""} />
      <Input label={t("banner.link")} name="link_url" maxLength={300} placeholder="/businesses/kalai-eco-plates/offers" hint={t("banner.linkHint")} defaultValue={row?.link_url ?? ""} />
      <Input label={t("banner.button")} name="button_label" maxLength={40} defaultValue={row?.button_label ?? ""} />
      <Input label={t("banner.order")} name="sort_order" type="number" min={0} step={1} required defaultValue={String(row?.sort_order ?? 0)} />
      <Input label={t("banner.starts")} name="starts_at" type="datetime-local" defaultValue={local(row?.starts_at ?? null)} />
      <Input label={t("banner.ends")} name="ends_at" type="datetime-local" defaultValue={local(row?.ends_at ?? null)} />
      <Checkbox label={t("banner.published")} name="is_published" defaultChecked={row?.is_published ?? true} />
    </>
  );

  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <div className="grid gap-6">
        <Panel title={t("store")}>
          <Form action={saveStoreSettings} submit={common("save")}>
            <div className="col-span-full"><Checkbox label={t("enabled")} name="store_enabled" defaultChecked={s.store_enabled} hint={t("enabledHint")} /></div>
            <Input label={t("announcement")} name="announcement" maxLength={200} wide hint={t("announcementHint")} defaultValue={s.announcement ?? ""} />
            <Input label={t("heroTitle")} name="hero_title" maxLength={120} defaultValue={s.hero_title ?? ""} />
            <Area label={t("heroText")} name="hero_text" rows={2} maxLength={300} wide={false} defaultValue={s.hero_text ?? ""} />

            <h3 className="title col-span-full mt-4 text-lg">{t("delivery")}</h3>
            <Input label={t("shippingCharge")} name="shipping_charge" type="number" min={0} step="0.01" required defaultValue={text(s.shipping_charge)} />
            <Input label={t("freeShipping")} name="free_shipping_threshold" type="number" min={0} step="0.01" hint={t("freeShippingHint")} defaultValue={text(s.free_shipping_threshold)} />
            <Input label={t("deliveryDays")} name="default_delivery_days" type="number" min={1} max={60} step={1} required defaultValue={text(s.default_delivery_days)} />
            <Input label={t("returnDays")} name="return_window_days" type="number" min={0} max={60} step={1} required hint={t("returnDaysHint")} defaultValue={text(s.return_window_days)} />
            <div className="col-span-full"><Checkbox label={t("restrictPincodes")} name="restrict_pincodes" defaultChecked={s.restrict_pincodes} hint={t("restrictPincodesHint")} /></div>

            <h3 className="title col-span-full mt-4 text-lg">{t("payments")}</h3>
            <div className="col-span-full grid gap-1">
              <Checkbox label={t("online")} name="online_payment_enabled" defaultChecked={s.online_payment_enabled} hint={isRazorpayConfigured ? t("onlineHint") : t("onlineNotConfigured")} />
              <Checkbox label={t("cod")} name="cod_enabled" defaultChecked={s.cod_enabled} hint={t("codHint")} />
            </div>
            <Input label={t("codMax")} name="cod_max_amount" type="number" min={1} step="0.01" hint={t("codMaxHint")} defaultValue={text(s.cod_max_amount)} />
            <Input label={t("paymentWindow")} name="payment_window_minutes" type="number" min={10} max={1440} step={1} required hint={t("paymentWindowHint")} defaultValue={text(s.payment_window_minutes)} />

            <h3 className="title col-span-full mt-4 text-lg">{t("tax")}</h3>
            <div className="col-span-full"><Checkbox label={t("pricesIncludeGst")} name="prices_include_gst" defaultChecked={s.prices_include_gst} hint={t("pricesIncludeGstHint")} /></div>
            <Input label={t("legalName")} name="legal_name" maxLength={120} defaultValue={s.legal_name ?? ""} />
            <Input label={t("gstin")} name="gstin" maxLength={15} hint={t("gstinHint")} defaultValue={s.gstin ?? ""} />
            <Input label={t("sellerState")} name="seller_state" required maxLength={60} hint={t("sellerStateHint")} defaultValue={s.seller_state} />
            <Input label={t("invoicePrefix")} name="invoice_prefix" required maxLength={10} hint={t("invoicePrefixHint")} defaultValue={s.invoice_prefix} />
            <Area label={t("businessAddress")} name="business_address" rows={3} maxLength={300} defaultValue={s.business_address ?? ""} />

            <h3 className="title col-span-full mt-4 text-lg">{t("support")}</h3>
            <Input label={t("supportEmail")} name="support_email" type="email" maxLength={254} defaultValue={s.support_email ?? ""} />
            <Input label={t("supportPhone")} name="support_phone" type="tel" maxLength={24} defaultValue={s.support_phone ?? ""} />
          </Form>
        </Panel>

        <Panel title={t("heroImage")}>
          <p className="mb-4 text-muted">{t("heroImageText")}</p>
          {s.hero_image_path && <div className="relative mb-4 aspect-[16/7] max-w-2xl overflow-hidden rounded-xl"><Image src={mediaUrl(s.hero_image_path)} alt="" fill sizes="42rem" className="object-cover" /></div>}
          <div className="flex flex-wrap gap-3">
            <UploadButton action={uploadHeroImage} label={s.hero_image_path ? t("replaceImage") : t("addImage")} accept="image/jpeg,image/png,image/webp" />
            {s.hero_image_path && <ActionButton action={removeHeroImage} label={t("removeImage")} confirm={t("removeImageConfirm")} tone="danger" />}
          </div>
        </Panel>

        <div className="grid gap-6 xl:grid-cols-2">
          <Panel title={t("pincodes")}>
            <p className="mb-4 text-muted">{s.restrict_pincodes ? t("pincodesOnly") : t("pincodesExtra")}</p>
            <Form action={savePincode} submit={t("pincode.save")} className="mb-5 grid gap-3 sm:grid-cols-2">
              <Input label={t("pincode.code")} name="pincode" required inputMode="numeric" maxLength={6} hint={t("pincode.codeHint")} />
              <Input label={t("pincode.area")} name="area" maxLength={80} />
              <Input label={t("pincode.days")} name="delivery_days" type="number" min={1} max={60} step={1} hint={t("pincode.daysHint")} />
              <Input label={t("pincode.extra")} name="extra_charge" type="number" min={0} step="0.01" defaultValue="0" />
              <Checkbox label={t("pincode.cod")} name="cod_available" defaultChecked />
              <Checkbox label={t("pincode.active")} name="is_active" defaultChecked />
            </Form>
            {pincodes.length === 0 ? <Empty>{t("pincode.none")}</Empty> : (
              <Table head={[t("pincode.code"), t("pincode.days"), t("pincode.extra"), ""]}>
                {pincodes.map((row) => (
                  <tr key={row.pincode}>
                    <td className="font-mono">{row.pincode}{row.area && <span className="block font-sans text-sm text-muted">{row.area}</span>}
                      {!row.is_active && <Pill status="inactive">{t("pincode.off")}</Pill>}{!row.cod_available && <span className="block text-sm text-muted">{t("pincode.noCod")}</span>}</td>
                    <td>{row.delivery_days ?? t("pincode.default")}</td>
                    <td>{Number(row.extra_charge) > 0 ? show.money(row.extra_charge) : "—"}</td>
                    <td><ActionButton action={deletePincode} fields={{ pincode: row.pincode }} label={t("pincode.delete")} confirm={t("pincode.deleteConfirm")} tone="danger" /></td>
                  </tr>
                ))}
              </Table>
            )}
            <p className="mt-3 text-sm text-muted">{t("pincode.editHint")}</p>
          </Panel>

          <Panel title={t("banners")}>
            <p className="mb-4 text-muted">{t("bannersText")}</p>
            {banners.length > 0 && (
              <ul className="mb-5 grid gap-3">
                {banners.map((row) => (
                  <li key={row.id} className="rounded-xl border border-line">
                    <details>
                      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 p-4">
                        <span><span className="font-semibold">{row.title}</span> <span className="text-sm text-muted">· {t(`banner.${row.placement}`)}</span></span>
                        <Pill status={row.is_published ? "published" : "draft"}>{row.is_published ? t("banner.live") : t("banner.draft")}</Pill>
                      </summary>
                      <div className="grid gap-4 border-t border-line p-4">
                        {row.image_path && <div className="relative aspect-[16/7] overflow-hidden rounded-lg"><Image src={mediaUrl(row.image_path)} alt="" fill sizes="30rem" className="object-cover" /></div>}
                        <Form action={saveBanner} submit={common("save")}>{bannerFields(row)}</Form>
                        <div className="flex flex-wrap gap-3 border-t border-line pt-4">
                          <UploadButton action={uploadBannerImage} fields={{ id: row.id }} label={row.image_path ? t("replaceImage") : t("addImage")} accept="image/jpeg,image/png,image/webp" />
                          <ActionButton action={deleteBanner} fields={{ id: row.id }} label={t("banner.delete")} confirm={t("banner.deleteConfirm")} tone="danger" />
                        </div>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
            <details className="rounded-xl border border-dashed border-line" open={banners.length === 0}>
              <summary className="cursor-pointer p-4 font-semibold">{t("banner.add")}</summary>
              <div className="border-t border-line p-4"><Form action={saveBanner} submit={t("banner.add")}>{bannerFields()}</Form></div>
            </details>
          </Panel>
        </div>
      </div>
    </>
  );
}
