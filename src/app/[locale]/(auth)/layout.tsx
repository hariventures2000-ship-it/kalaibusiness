import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import Image from "next/image";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { businesses } from "@/data/businesses";
import { clientMessages } from "@/i18n/client-messages";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/** Shared frame for sign in, registration, and password pages. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("auth");
  const common = await getTranslations("common");
  return (
    <NextIntlClientProvider messages={clientMessages(await getMessages(), ["auth"])}>
      <div className="relative min-h-svh overflow-hidden">
        <div aria-hidden="true" className="orb -top-52 left-[-12%] size-[50rem] opacity-35" />
        <div aria-hidden="true" className="orb right-[-14%] bottom-[-20%] size-[44rem] opacity-25 [--orb:var(--color-cyan)]" />
        <div className="container-page relative grid min-h-svh items-center gap-14 pt-28 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,33rem)] lg:gap-20">
          <div className="hidden lg:block">
            <p className="display max-w-[16ch] text-[clamp(2rem,3.4vw,3.2rem)] lang-ta:text-[clamp(1.6rem,2.6vw,2.4rem)]">{t("aside")}</p>
            <ul className="mt-10 flex h-64 max-w-lg gap-3">
              {businesses.map(({ slug, name, paneImage, accent, icon: Icon }) => (
                <li key={slug} className="keep-dark relative flex-1 overflow-hidden rounded-3xl">
                  <Image src={paneImage} alt="" fill sizes="12rem" placeholder="blur" className="object-cover" />
                  <div className="absolute inset-0 bg-linear-to-t from-ink/95 via-ink/35 to-ink/10" />
                  <p className="card-title absolute inset-x-4 bottom-4 text-base">
                    <Icon aria-hidden="true" className="mb-2 size-5" style={{ color: accent }} />
                    {name}
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <div className="glass mx-auto w-full max-w-xl rounded-3xl !bg-navy/55 p-5 sm:p-9">
            <div className="relative">
              {isSupabaseConfigured ? children : (
                <div className="py-8 text-center">
                  <h1 className="sr-only">{common("signIn")}</h1>
                  <p className="text-lg">{t("notConfigured")}</p>
                  <ButtonLink href="/contact" className="mt-7">{common("contactUs")}</ButtonLink>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </NextIntlClientProvider>
  );
}
