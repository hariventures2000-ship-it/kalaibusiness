import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { signOut } from "@/actions/auth";
import { Submit } from "@/components/Form";
import { getAccount } from "@/lib/access";

export default async function NoAccessPage() {
  const account = await getAccount();
  if (!account) redirect("/login");
  if (account.isActive && account.role !== "CUSTOMER") redirect("/");
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="title text-2xl">{t("noAccess")}</h1>
      <p className="mt-2 mb-6 text-muted">{t("noAccessText", { email: account.email })}</p>
      <form action={signOut}><Submit>{t("signOut")}</Submit></form>
    </>
  );
}
