import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";

/** /dashboard/travels/track/REF is the same page as /dashboard/travels/REF/track. */
export default async function TrackAlias({ params }: PageProps<"/[locale]/dashboard/travels/track/[reference]">) {
  const { reference } = await params;
  redirect({ href: `/dashboard/travels/${encodeURIComponent(reference)}/track`, locale: await getLocale() });
}
