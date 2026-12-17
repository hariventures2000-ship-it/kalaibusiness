import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn } from "@/actions/auth";
import { Form, Input, Message, PasswordInput } from "@/components/Form";
import { getAccount, safePath } from "@/lib/access";

export async function generateMetadata() {
  return { title: (await getTranslations("auth"))("signIn") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  if ((await getAccount())?.isActive) redirect(safePath(next));
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="title text-2xl">{t("signIn")}</h1>
      <p className="mt-1 mb-6 text-muted">{t("signInText")}</p>
      {error === "LINK_EXPIRED" && <div className="mb-5"><Message code="LINK_EXPIRED" /></div>}
      <Form action={signIn} submit={t("signIn")} className="grid gap-4">
        <input type="hidden" name="next" value={safePath(next)} />
        <Input label={t("email")} name="email" type="email" autoComplete="username" required />
        <PasswordInput label={t("password")} name="password" autoComplete="current-password" />
      </Form>
      <p className="mt-6"><Link href="/forgot-password" className="link">{t("forgot")}</Link></p>
    </>
  );
}
