import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn, signInWithGoogle } from "@/actions/auth";
import { Form, Input, Message, PasswordInput, Submit } from "@/components/Form";
import { getOwner, safePath } from "@/lib/access";

export async function generateMetadata() {
  return { title: (await getTranslations("auth"))("signIn") };
}

/** Messages that can arrive in the address after a link or Google sends someone back. */
const shownErrors = new Set(["LINK_EXPIRED", "OAUTH_FAILED", "OAUTH_CANCELLED", "RATE_LIMITED", "NOT_CONFIGURED", "NOT_OWNER"]);

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" focusable="false">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8L20 3.2A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  if (await getOwner()) redirect(safePath(next));
  const t = await getTranslations("auth");
  const code = typeof error === "string" && shownErrors.has(error) ? error : undefined;
  return (
    <>
      <h1 className="title text-2xl">{t("signIn")}</h1>
      <p className="mt-1 mb-6 text-muted">{t("signInText")}</p>
      {code && <div className="mb-5"><Message code={code} /></div>}
      <Form action={signIn} submit={t("signIn")} className="grid gap-4 [&_button[type=submit]]:w-full">
        <input type="hidden" name="next" value={safePath(next)} />
        <Input label={t("email")} name="email" type="email" autoComplete="username" required />
        <PasswordInput label={t("password")} name="password" autoComplete="current-password" />
      </Form>
      <p className="mt-4 text-right"><Link href="/forgot-password" className="link">{t("forgot")}</Link></p>
      <p className="my-5 flex items-center gap-4 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        {t("or")}
      </p>
      <form action={signInWithGoogle} className="grid [&>button]:w-full">
        <input type="hidden" name="next" value={safePath(next)} />
        <Submit tone="quiet">
          <GoogleIcon /> {t("google")}
        </Submit>
      </form>
    </>
  );
}
