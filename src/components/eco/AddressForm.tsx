"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect } from "react";
import { saveAddress } from "@/actions/eco";
import type { Address } from "@/lib/eco/types";
import type { FormState } from "@/lib/form";
import { EcoField, Notice, Submit } from "./Forms";

const STATES = [
  "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand",
  "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

/** Add or edit a delivery address. The database keeps one default per person. */
export function AddressForm({ address, onSaved, onCancel }: { address?: Address; onSaved?: (id: string) => void; onCancel?: () => void }) {
  const t = useTranslations("eco.address");
  const [state, action] = useActionState<FormState & { id?: string }, FormData>(saveAddress, {});
  useEffect(() => {
    if (state.ok && state.id) onSaved?.(state.id);
  }, [state, onSaved]);
  const v = (key: keyof Address) => (address?.[key] as string | null | undefined) ?? undefined;

  return (
    <form action={action} noValidate className="grid gap-4 sm:grid-cols-2">
      {address && <input type="hidden" name="id" value={address.id} />}
      <EcoField label={t("name")} name="full_name" state={state} defaultValue={v("full_name")} autoComplete="name" required />
      <EcoField label={t("phone")} name="phone" state={state} defaultValue={v("phone")} type="tel" autoComplete="tel" required />
      <EcoField label={t("line1")} name="line1" state={state} defaultValue={v("line1")} wide autoComplete="address-line1" required />
      <EcoField label={t("line2")} name="line2" state={state} defaultValue={v("line2")} wide autoComplete="address-line2" />
      <EcoField label={t("city")} name="city" state={state} defaultValue={v("city")} autoComplete="address-level2" required />
      <EcoField label={t("district")} name="district" state={state} defaultValue={v("district")} />
      <EcoField label={t("state")} name="state" state={state} as="select" defaultValue={v("state") ?? "Tamil Nadu"}
        options={STATES.map((value) => ({ value, label: value }))} />
      <EcoField label={t("pincode")} name="postal_code" state={state} defaultValue={v("postal_code")} inputMode="numeric" maxLength={6} autoComplete="postal-code" required />
      <EcoField label={t("kind")} name="kind" state={state} as="select" defaultValue={v("kind") ?? "home"}
        options={(["home", "work", "other"] as const).map((value) => ({ value, label: t(`kinds.${value}`) }))} />
      <label className="flex min-h-11 items-center gap-2.5 self-end">
        <input type="checkbox" name="is_default" defaultChecked={address?.is_default} className="size-4 accent-[var(--eco-forest)]" /> {t("makeDefault")}
      </label>
      <p className="text-sm text-muted sm:col-span-2">{t("country")}</p>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Submit>{address ? t("save") : t("add")}</Submit>
        {onCancel && <button type="button" onClick={onCancel} className="eco-btn eco-btn-ghost">{t("cancel")}</button>}
      </div>
      <div className="sm:col-span-2"><Notice code={state.code} success={state.ok ? t("saved") : undefined} /></div>
    </form>
  );
}
