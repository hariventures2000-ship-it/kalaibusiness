import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";

/** Kalai Construction has its own website with a detailed quotation form, so the account menu goes straight there. */
export default async function ConstructionPage() {
  redirect({ href: "/businesses/kalai-construction", locale: await getLocale() });
}
