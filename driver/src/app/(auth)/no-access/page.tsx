import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { signOut } from "@/actions/auth";
import { Submit } from "@/components/Form";
import { getAccount } from "@/lib/access";

const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001";
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/** Anyone signed in who is not a linked driver: the owner and customers are sent to their own sites. */
export default async function NoAccessPage() {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.isActive && account.driver) redirect("/");
  const t = await getTranslations("auth");
  const owner = account.role === "SUPER_ADMIN";
  const text = !account.isActive ? t("accountBlocked") : owner ? t("ownerGoesElsewhere") : account.role === "DRIVER" ? t("driverNotLinked") : t("noAccessText", { email: account.email });
  return (
    <>
      <h1 className="title text-2xl">{t("noAccess")}</h1>
      <p className="mt-2 mb-6 text-muted">{text}</p>
      {account.isActive && owner && <a href={adminUrl} className="button mb-4">{t("openAdmin")}</a>}
      {account.isActive && account.role === "CUSTOMER" && <a href={siteUrl} className="button mb-4">{t("openSite")}</a>}
      <form action={signOut}><Submit tone="quiet">{t("signOut")}</Submit></form>
    </>
  );
}
