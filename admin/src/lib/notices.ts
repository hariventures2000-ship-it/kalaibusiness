import "server-only";
import { getTranslations } from "next-intl/server";
import { businessNames, type BusinessSlug } from "./access";
import { getShow } from "./show";

export interface Notice {
  id: string; type: string; read_at: string | null; created_at: string;
  data: {
    booking_id?: string; reference?: string; enquiry_id?: string; subject?: string; business?: string; amount?: number;
    order_id?: string; number?: string; variant_id?: string; sku?: string; stock?: number;
  };
}

/** The sentence for a notification, and the page it is about. */
export async function describeNotice() {
  const t = await getTranslations("notifications");
  const general = (await getTranslations("enquiry"))("general");
  const show = await getShow();
  return ({ type, data }: Notice) => ({
    text: t(t.has(`types.${type}`) ? `types.${type}` : "types.other", {
      reference: data.reference ?? "", subject: data.subject ?? "", amount: data.amount == null ? "" : show.money(data.amount),
      business: businessNames[data.business as BusinessSlug] ?? general,
      number: data.number ?? "", sku: data.sku ?? "", stock: data.stock ?? 0,
    }),
    href: data.booking_id ? `/bookings/${data.booking_id}` : data.enquiry_id ? `/enquiries/${data.enquiry_id}`
      : data.order_id ? `/eco/orders/${data.order_id}` : data.variant_id ? `/eco/inventory?variant=${data.variant_id}` : undefined,
  });
}
