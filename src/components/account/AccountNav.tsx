"use client";

import { Bell, Compass, HardHat, LayoutDashboard, Leaf, LifeBuoy, LogOut, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { signOut } from "@/actions/auth";
import { usePathname } from "@/i18n/navigation";
import { SiteLink } from "../ui/SiteLink";

const items = [
  { href: "/dashboard", key: "overview", icon: LayoutDashboard },
  { href: "/dashboard/travels", key: "travels", icon: Compass },
  { href: "/dashboard/eco-plates", key: "eco", icon: Leaf },
  { href: "/businesses/kalai-construction", key: "construction", icon: HardHat },
  { href: "/dashboard/notifications", key: "notifications", icon: Bell },
  { href: "/dashboard/settings", key: "settings", icon: Settings },
  { href: "/dashboard/help", key: "help", icon: LifeBuoy },
] as const;

export function AccountNav({ unread }: { unread: number }) {
  const t = useTranslations("dashboard");
  const pathname = usePathname();
  const current = useRef<HTMLLIElement>(null);

  // On small screens the menu scrolls sideways; keep the current page's tab in sight.
  useEffect(() => {
    const tab = current.current;
    tab?.parentElement?.scrollTo({ left: tab.offsetLeft - 60 });
  }, [pathname]);

  const row = "flex min-h-11 items-center gap-3 rounded-2xl px-4 whitespace-nowrap transition-colors";
  return (
    <nav aria-label={t("nav.label")} className="glass rounded-3xl p-2 lg:sticky lg:top-28 print:hidden">
      <ul data-lenis-prevent="" className="relative flex gap-1 overflow-x-auto [scrollbar-width:none] lg:flex-col lg:overflow-visible">
        {items.map(({ href, key, icon: Icon }) => {
          const isCurrent = href === "/dashboard" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href} ref={isCurrent ? current : undefined}>
              <SiteLink
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                className={`${row} ${isCurrent ? "bg-violet-deep font-medium text-white" : "text-muted hover:bg-white/8 hover:text-white"}`}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                {t(`nav.${key}`)}
                {key === "notifications" && unread > 0 && (
                  <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-cyan px-1.5 text-sm font-semibold text-ink">
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </SiteLink>
            </li>
          );
        })}
        <li className="lg:mt-1 lg:border-t lg:border-line lg:pt-1">
          <form action={signOut}>
            <button type="submit" className={`${row} w-full text-muted hover:bg-white/8 hover:text-white`}>
              <LogOut aria-hidden="true" className="size-5 shrink-0" /> {t("signOut")}
            </button>
          </form>
        </li>
      </ul>
    </nav>
  );
}
