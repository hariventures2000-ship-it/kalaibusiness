import { Building, Clock, Mail, MapPin, MessageCircle, Phone, type LucideIcon } from "lucide-react";
import { company, mailHref, telHref, whatsappHref } from "@/data/company";

interface Row {
  icon: LucideIcon;
  label: string;
  value: string | null;
  href?: string | null;
}

const rows: Row[] = [
  { icon: Building, label: "Company", value: company.name },
  { icon: Phone, label: "Phone", value: company.phone, href: telHref },
  { icon: MessageCircle, label: "WhatsApp", value: company.whatsapp && "Chat with us", href: whatsappHref },
  { icon: Mail, label: "Email", value: company.email, href: mailHref },
  { icon: MapPin, label: "Address", value: company.address },
  { icon: Clock, label: "Business hours", value: company.businessHours },
];

export function ContactInfo() {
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
              (value ?? <span className="font-normal text-muted italic">To be added</span>)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
