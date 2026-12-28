"use client";

import { LoaderCircle, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { deleteAddress, makeDefaultAddress } from "@/actions/eco";
import { AddressForm } from "@/components/eco/AddressForm";
import { useRouter } from "@/i18n/navigation";
import type { Address } from "@/lib/eco/types";

/** Saved delivery addresses: add, edit, remove, choose the default. */
export function AddressBook({ addresses }: { addresses: Address[] }) {
  const t = useTranslations("eco.address");
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(addresses.length ? null : "new");
  const [working, start] = useTransition();
  const done = () => {
    setEditing(null);
    router.refresh();
  };
  return (
    <div className="grid gap-4">
      {addresses.map((address) => (
        <article key={address.id} className="eco-card p-5">
          {editing === address.id ? <AddressForm address={address} onSaved={done} onCancel={() => setEditing(null)} /> : (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="font-semibold">{address.full_name} <span className="text-sm font-normal text-muted">· {t(`kinds.${address.kind}`)}</span>
                  {address.is_default && <span className="eco-badge ml-2 bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]">{t("default")}</span>}</p>
                <p className="mt-1 text-muted">{[address.line1, address.line2, address.city, address.district, address.state, address.postal_code].filter(Boolean).join(", ")}</p>
                <p className="text-muted">{address.phone}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {!address.is_default && (
                  <button type="button" disabled={working} onClick={() => start(async () => { await makeDefaultAddress(address.id); router.refresh(); })} className="eco-btn eco-btn-ghost eco-btn-sm">
                    <Star aria-hidden="true" className="size-4" /> {t("makeDefaultShort")}
                  </button>
                )}
                <button type="button" onClick={() => setEditing(address.id)} className="eco-btn eco-btn-ghost eco-btn-sm"><Pencil aria-hidden="true" className="size-4" /> {t("edit")}</button>
                <button type="button" disabled={working} onClick={() => start(async () => { await deleteAddress(address.id); router.refresh(); })} className="eco-btn eco-btn-danger eco-btn-sm">
                  {working ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Trash2 aria-hidden="true" className="size-4" />} {t("delete")}
                </button>
              </div>
            </div>
          )}
        </article>
      ))}
      {editing === "new" ? (
        <div className="eco-card p-5"><AddressForm onSaved={done} onCancel={addresses.length ? () => setEditing(null) : undefined} /></div>
      ) : (
        addresses.length < 20 && <button type="button" onClick={() => setEditing("new")} className="eco-btn eco-btn-primary w-fit"><Plus aria-hidden="true" className="size-4" /> {t("addNew")}</button>
      )}
    </div>
  );
}
