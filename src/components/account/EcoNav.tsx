"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { SiteLink } from "../ui/SiteLink";

const items = [
  { href: "/dashboard/eco-plates", key: "overview" },
  { href: "/dashboard/eco-plates/orders", key: "orders" },
  { href: "/dashboard/eco-plates/addresses", key: "addresses" },
  { href: "/dashboard/eco-plates/enquiries", key: "enquiries" },
  { href: "/businesses/kalai-eco-plates/wishlist", key: "wishlist" },
  { href: "/businesses/kalai-eco-plates", key: "store" },
] as const;

export function EcoNav() {
  const t = useTranslations("eco.account.nav");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="-mx-1 max-w-full overflow-x-auto px-1 [scrollbar-width:none]">
      <ul className="flex w-max gap-1 rounded-xl border border-line bg-black/20 p-1">
        {items.map(({ href, key }) => {
          const active = href === "/dashboard/eco-plates" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={key}>
              <SiteLink href={href} aria-current={active ? "page" : undefined}
                className={`flex min-h-10 items-center rounded-lg px-3.5 text-sm whitespace-nowrap ${active ? "bg-[#2f6b47] font-medium text-white" : "text-muted hover:text-white"}`}>
                {t(key)}
              </SiteLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
