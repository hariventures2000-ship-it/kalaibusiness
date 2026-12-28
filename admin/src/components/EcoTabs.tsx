"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = ["", "/orders", "/products", "/categories", "/inventory", "/coupons", "/reviews", "/subscribers", "/settings"] as const;

/** The store's sections. Reads the address in the browser, so the current one stays right while moving between them. */
export function EcoTabs() {
  const t = useTranslations("eco.tabs");
  const pathname = usePathname();
  return (
    <nav aria-label={t("label")} className="-mx-1 mb-6 overflow-x-auto px-1 no-print [scrollbar-width:none]">
      <ul className="flex w-max gap-2">
        {items.map((item) => {
          const href = `/eco${item}`;
          const current = item === "" ? pathname === "/eco" : pathname.startsWith(href);
          return (
            <li key={item}>
              <Link href={href} aria-current={current ? "page" : undefined}
                className={`block rounded-full border px-4 py-2 text-[0.95rem] whitespace-nowrap ${current ? "border-cyan bg-cyan font-semibold text-ink" : "border-line text-muted hover:border-cyan hover:text-white"}`}>
                {t(item === "" ? "overview" : item.slice(1))}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
