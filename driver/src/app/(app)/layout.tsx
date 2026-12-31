import { LogOut } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { signOut } from "@/actions/auth";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import type { TrackingState } from "@/actions/tracking";
import { DutyTracker } from "@/components/DutyTracker";
import { Sidebar } from "@/components/Sidebar";
import { StatusBanner } from "@/components/StatusBanner";
import { requireDriver } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

const menu = [
  { key: "dashboard", href: "/" },
  { key: "assignments", href: "/assignments" },
  { key: "upcoming", href: "/upcoming" },
  { key: "active", href: "/active" },
  { key: "history", href: "/history" },
  { key: "notifications", href: "/notifications" },
  { key: "documents", href: "/documents" },
  { key: "profile", href: "/profile" },
  { key: "help", href: "/help" },
];

/** Only signed-in drivers get past this. Every page and action checks again. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const account = await requireDriver();
  const t = await getTranslations("nav");
  const common = await getTranslations("common");
  const auth = await getTranslations("auth");
  const supabase = await createClient();
  const { count: unread } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", account.id).is("read_at", null);
  // Until the database has the live tracking update, this call fails and the panel stays hidden.
  const { data: tracking } = account.canOperate ? await supabase.rpc("driver_tracking_state") : { data: null };
  const items = menu.map(({ key, href }) => ({ key, href, label: t(key), badge: key === "notifications" ? unread ?? 0 : 0 }));

  return (
    <div className="lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <a href="#main" className="fixed top-2 left-2 z-[70] -translate-y-20 rounded-full bg-white px-4 py-2 font-semibold text-ink focus:translate-y-0">{common("skip")}</a>
      <Sidebar
        items={items}
        brand={<Logo label={common("portal")} />}
        labels={{ open: common("openMenu"), close: common("closeMenu"), menu: common("menu"), unread: common("unread"), createdBy: common("createdBy") }}
        footer={
          <>
            <p className="truncate text-sm text-muted">{account.name}</p>
            <div className="flex items-center gap-2"><ThemeToggle /><LanguageSwitch /></div>
            <form action={signOut}>
              <button type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-muted hover:bg-white/7 hover:text-white">
                <LogOut aria-hidden="true" className="size-[1.15rem]" /> {auth("signOut")}
              </button>
            </form>
          </>
        }
      />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[72rem] min-w-0 px-4 py-6 outline-none sm:px-8 sm:py-9">
        <StatusBanner driver={account.driver} />
        <DutyTracker initial={(tracking as TrackingState | null) ?? null} />
        {children}
      </main>
    </div>
  );
}
