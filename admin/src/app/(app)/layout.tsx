import { Bell, LogOut } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { chooseBusiness, signOut } from "@/actions/auth";
import { BusinessSwitcher, ProfileMenu } from "@/components/HeaderTools";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import { Shell } from "@/components/Shell";
import { businessNames, businessSlugs, getBusiness, requireOwner } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

/** The menu, in order. "also" marks a second address that belongs to the same entry. */
const menu: { key: string; href: string; also?: string }[] = [
  { key: "overview", href: "/" },
  { key: "businesses", href: "/businesses" },
  { key: "customers", href: "/customers", also: "/enquiries" },
  { key: "bookings", href: "/bookings" },
  { key: "drivers", href: "/drivers" },
  { key: "vehicles", href: "/vehicles" },
  { key: "eco", href: "/eco" },
  { key: "products", href: "/products" },
  { key: "services", href: "/services", also: "/projects" },
  { key: "finance", href: "/finance" },
  { key: "pricing", href: "/pricing" },
  { key: "reports", href: "/reports" },
  { key: "notifications", href: "/notifications" },
  { key: "reviews", href: "/reviews" },
  { key: "website", href: "/website" },
  { key: "live", href: "/live" },
  { key: "security", href: "/security" },
  { key: "activity", href: "/activity" },
  { key: "integrations", href: "/integrations" },
  { key: "settings", href: "/settings" },
  { key: "account", href: "/account" },
];
/** The newest migration this version of the portal relies on. */
const DATABASE_VERSION = 11;

/** Turns everyone but the owner away before anything is sent. Every page and action checks again. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const owner = await requireOwner();
  const t = await getTranslations("nav");
  const common = await getTranslations("common");
  const auth = await getTranslations("auth");
  const supabase = await createClient();
  const [{ data: version }, { count }, { count: enquiries }, { count: orders }, { data: lostGps }, business, store] = await Promise.all([
    supabase.rpc("platform_version"),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", owner.id).is("read_at", null),
    supabase.from("customer_enquiries").select("id", { count: "exact", head: true }).eq("status", "new"),
    // Store orders waiting for the owner: new ones to prepare and cancellation requests.
    supabase.from("eco_orders").select("id", { count: "exact", head: true }).in("status", ["confirmed", "cancellation_requested"]),
    // Trips under way whose driver's phone has stopped reporting.
    supabase.rpc("tracking_alert_count"),
    getBusiness(),
    cookies(),
  ]);
  const unread = count ?? 0;
  const badges: Record<string, number> = { notifications: unread, customers: enquiries ?? 0, eco: orders ?? 0, live: Number(lostGps ?? 0) };
  const exit = (
    <form action={signOut}>
      <button type="submit" className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-[0.95rem] text-muted hover:bg-white/7 hover:text-white lang-ta:text-[0.87rem]">
        <LogOut aria-hidden="true" className="size-[1.15rem] shrink-0" /> <span>{auth("signOut")}</span>
      </button>
    </form>
  );
  const isReady = Number(version ?? 0) >= DATABASE_VERSION;

  return (
    <>
      <a href="#main" className="fixed top-2 left-2 z-[70] -translate-y-20 rounded-full bg-white px-4 py-2 font-semibold text-ink focus:translate-y-0">{common("skip")}</a>
      <Shell
        items={menu.map((item) => ({ ...item, label: t(item.key), badge: badges[item.key] ?? 0 }))}
        brand={<Logo label={common("portal")} />}
        startCollapsed={store.get("kalai-menu")?.value === "small"}
        labels={{ open: common("openMenu"), close: common("closeMenu"), menu: common("menu"), unread: common("unread"), collapse: common("collapseMenu"), expand: common("expandMenu"), createdBy: common("createdBy") }}
        footer={exit}
        tools={
          <>
            <BusinessSwitcher
              action={chooseBusiness}
              label={common("business")}
              current={business ?? ""}
              options={[{ value: "", label: common("allBusinesses") }, ...businessSlugs.map((slug) => ({ value: slug, label: businessNames[slug] }))]}
            />
            <span className="grow max-sm:hidden" />
            <ThemeToggle />
            <div className="max-md:hidden"><LanguageSwitch /></div>
            <Link href="/notifications" aria-label={`${t("notifications")}${unread ? `: ${unread} ${common("unread")}` : ""}`} className="icon-button relative">
              <Bell aria-hidden="true" className="size-5" />
              {unread > 0 && <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 rounded-full bg-cyan px-1.5 text-xs font-semibold text-ink">{unread > 99 ? "99+" : unread}</span>}
            </Link>
            <ProfileMenu initial={(owner.name || "K").slice(0, 1).toUpperCase()} name={owner.name} label={common("profileMenu")}>
              <div className="border-b border-line px-3 pb-3">
                <p className="truncate font-semibold">{owner.name}</p>
                <p className="truncate text-sm text-muted">{owner.email}</p>
                <p className="mt-1 text-sm text-cyan">{t("owner")}</p>
              </div>
              {["account", "security", "settings"].map((key) => (
                <Link key={key} href={`/${key}`} className="rounded-xl px-3 py-2 text-muted hover:bg-white/7 hover:text-white">{t(key)}</Link>
              ))}
              <div className="px-1 py-1 md:hidden"><LanguageSwitch /></div>
              {exit}
            </ProfileMenu>
          </>
        }
      >
        {isReady ? children : (
          <section role="alert" className="panel max-w-2xl p-6">
            <h1 className="title text-xl">{common("databaseTitle")}</h1>
            <p className="mt-2 text-muted">{common("databaseText")}</p>
            <p className="mt-3 text-sm text-muted">{common("databaseFiles")}</p>
            <ul className="mt-1 grid gap-1 font-mono text-sm break-all">
              {Number(version ?? 0) < 10 && <li>supabase/migrations/20261226000100_eco_store.sql</li>}
              <li>supabase/migrations/20261227000100_live_tracking.sql</li>
            </ul>
          </section>
        )}
      </Shell>
    </>
  );
}
