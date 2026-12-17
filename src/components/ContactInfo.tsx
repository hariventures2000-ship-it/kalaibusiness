import { Building, Clock, Mail, MapPin, MessageCircle, Phone, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getCompany } from "@/lib/content";

interface Row {
  icon: LucideIcon;
  label: string;
  value: string | null;
  href?: string | null;
}

export async function ContactInfo() {
  const t = await getTranslations("contact");
  const common = await getTranslations("common");
  const company = await getCompany();
  const rows: Row[] = [
    { icon: Building, label: t("company"), value: company.name },
    { icon: Phone, label: t("phone"), value: company.phone, href: company.links.tel },
    { icon: MessageCircle, label: t("whatsapp"), value: company.whatsapp && t("whatsappAction"), href: company.links.whatsapp },
    { icon: Mail, label: t("email"), value: company.email, href: company.links.mail },
    { icon: MapPin, label: t("address"), value: company.address },
    { icon: Clock, label: t("hours"), value: company.businessHours },
  ];

  return (
    <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-1">
      {rows.map(({ icon: Icon, label, value, href }) => (
        <div key={label} className="relative min-h-11 min-w-0 pl-15">
          <dt className="text-base text-muted">
            <span className="absolute top-0.5 left-0 grid size-11 place-items-center rounded-xl border border-line bg-[var(--glass)] text-accent">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            {label}
          </dt>
          <dd className="font-semibold [overflow-wrap:anywhere]">
            {value && href ? (
              <a
                href={href}
                {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="inline-block py-0.5 underline-offset-4 transition-colors hover:text-accent hover:underline"
              >
                {value}
              </a>
            ) : (
              (value ?? <span className="font-normal text-muted italic">{common("toBeAdded")}</span>)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
