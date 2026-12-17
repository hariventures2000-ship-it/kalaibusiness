import { LogOut } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { signOut } from "@/actions/auth";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { Logo } from "@/components/Logo";
import { Sidebar } from "@/components/Sidebar";
import { getAccount, safePath, type Permission } from "@/lib/access";

const menu: { key: string; href: string; permission: Permission }[] = [
  { key: "trips", href: "/trips", permission: "driver" },
  { key: "overview", href: "/", permission: "staff" },
  { key: "bookings", href: "/bookings", permission: "kalai-travels" },
  { key: "vehicles", href: "/vehicles", permission: "kalai-travels" },
  { key: "drivers", href: "/drivers", permission: "kalai-travels" },
  { key: "customers", href: "/customers", permission: "staff" },
  { key: "kalai-travels", href: "/kalai-travels", permission: "kalai-travels" },
  { key: "kalai-eco-plates", href: "/kalai-eco-plates", permission: "kalai-eco-plates" },
  { key: "kalai-construction", href: "/kalai-construction", permission: "kalai-construction" },
  { key: "enquiries", href: "/enquiries", permission: "staff" },
  { key: "reviews", href: "/reviews", permission: "staff" },
  { key: "reports", href: "/reports", permission: "staff" },
  { key: "admins", href: "/admins", permission: "super" },
  { key: "settings", href: "/settings", permission: "super" },
  { key: "activity", href: "/activity", permission: "super" },
];

/** Turns visitors away before anything is sent. Every page inside also checks its own permission. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const account = await getAccount();
  if (!account) redirect(`/login?next=${encodeURIComponent(safePath((await headers()).get("x-path")))}`);
  if (!account.isActive || account.role === "CUSTOMER") redirect("/no-access");
  const t = await getTranslations("nav");
  const common = await getTranslations("common");
  const auth = await getTranslations("auth");
  const items = [...menu.filter(({ permission }) => account.can(permission)), { key: "account", href: "/account" }]
    .map(({ key, href }) => ({ key, href, label: t(key) }));

  return (
    <div className="lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a href="#main" className="fixed top-2 left-2 z-[70] -translate-y-20 rounded-full bg-white px-4 py-2 font-semibold text-ink focus:translate-y-0">{common("skip")}</a>
      <Sidebar
        items={items}
        brand={<Logo label={t(`roles.${account.role}`)} />}
        labels={{ open: common("openMenu"), close: common("closeMenu"), menu: common("menu") }}
        footer={
          <>
            <p className="truncate text-sm text-muted">{account.name}</p>
            <LanguageSwitch />
            <form action={signOut}>
              <button type="submit" className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-muted hover:bg-white/7 hover:text-white">
                <LogOut aria-hidden="true" className="size-[1.15rem]" /> {auth("signOut")}
              </button>
            </form>
          </>
        }
      />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[82rem] min-w-0 px-4 py-6 outline-none sm:px-8 sm:py-9">{children}</main>
    </div>
  );
}
