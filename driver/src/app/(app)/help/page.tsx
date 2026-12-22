import { Mail, MessageCircle, Phone, Siren } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { PageTitle, Panel } from "@/components/ui";
import { requireDriver } from "@/lib/access";
import { getSettings } from "@/lib/settings";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("help") };
}

/** Office contacts from the company settings, and what to do in an emergency. */
export default async function HelpPage() {
  await requireDriver();
  const t = await getTranslations("pages.help");
  const settings = await getSettings();
  const hours = (await getLocale()) === "ta" ? settings.hoursTa || settings.hoursEn : settings.hoursEn;
  const digits = (value: string) => value.replace(/[^\d+]/g, "");
  return (
    <>
      <PageTitle title={t("title")} text={t("text")} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t("office")}>
          {settings.phone || settings.whatsapp || settings.email ? (
            <ul className="grid gap-3">
              {settings.phone && <li><a href={`tel:${digits(settings.phone)}`} className="button button-quiet min-h-12 w-full justify-start"><Phone aria-hidden="true" className="size-5" /> {t("call")} · {settings.phone}</a></li>}
              {settings.whatsapp && <li><a href={`https://wa.me/${digits(settings.whatsapp).replace("+", "")}`} target="_blank" rel="noopener noreferrer" className="button button-quiet min-h-12 w-full justify-start"><MessageCircle aria-hidden="true" className="size-5" /> WhatsApp · {settings.whatsapp}</a></li>}
              {settings.email && <li><a href={`mailto:${settings.email}`} className="button button-quiet min-h-12 w-full justify-start"><Mail aria-hidden="true" className="size-5" /> {settings.email}</a></li>}
            </ul>
          ) : <p className="text-muted">{t("noContacts")}</p>}
          {hours && <p className="mt-4 text-sm text-muted">{t("hours")}: {hours}</p>}
        </Panel>
        <Panel title={t("emergency")}>
          <div className="flex gap-3">
            <Siren aria-hidden="true" className="mt-1 size-6 shrink-0 text-danger" />
            <div className="grid gap-2">
              <p>{t("emergencyText")}</p>
              <a href="tel:112" className="button button-danger min-h-12 w-fit">{t("call112")}</a>
            </div>
          </div>
        </Panel>
        <Panel title={t("faq")} className="lg:col-span-2">
          <dl className="grid gap-4">
            {(["accept", "decline", "location", "problem", "documents"] as const).map((key) => (
              <div key={key}><dt className="font-semibold">{t(`q.${key}`)}</dt><dd className="text-muted">{t(`a.${key}`)}</dd></div>
            ))}
          </dl>
        </Panel>
      </div>
    </>
  );
}
