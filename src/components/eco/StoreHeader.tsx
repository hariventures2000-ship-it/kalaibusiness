"use client";

import { ArrowLeft, Heart, Home, LayoutGrid, Leaf, Menu, Search, ShoppingBag, UserRound, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { suggestProducts } from "@/actions/eco";
import { SiteLink } from "@/components/ui/SiteLink";
import { usePathname, useRouter } from "@/i18n/navigation";
import { storePath } from "@/lib/eco/types";
import { mediaUrl } from "@/lib/supabase/config";
import { useCart } from "./CartProvider";

export function StoreLogo({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className={`grid size-10 place-items-center rounded-2xl ${light ? "bg-white/12 text-white" : "bg-[var(--eco-forest)] text-[var(--eco-beige)]"}`}>
        <Leaf aria-hidden="true" className="size-5" strokeWidth={1.8} />
      </span>
      <span className="leading-none">
        <span className={`eco-display block text-[1.25rem] ${light ? "text-white" : "text-[var(--eco-forest)]"}`}>Kalai Eco Plates</span>
        <span className={`mt-1 block text-[0.68rem] font-medium tracking-[0.18em] uppercase ${light ? "text-white/70" : "text-[var(--eco-earth)]"}`}>by Kalai Agency</span>
      </span>
    </span>
  );
}

function SearchBox({ autoFocus = false, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const t = useTranslations("eco.header");
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState("");
  const [found, setHits] = useState<Awaited<ReturnType<typeof suggestProducts>>>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const hits = value.trim().length < 2 ? [] : found;

  useEffect(() => {
    clearTimeout(timer.current);
    if (value.trim().length < 2) return;
    timer.current = setTimeout(async () => setHits(await suggestProducts(value)), 220);
    return () => clearTimeout(timer.current);
  }, [value]);

  const go = (path: string) => {
    setOpen(false);
    onDone?.();
    router.push(path);
  };

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        if (active >= 0 && hits[active]) return go(storePath(`/product/${hits[active].slug}`));
        go(`${storePath("/shop")}${value.trim() ? `?q=${encodeURIComponent(value.trim())}` : ""}`);
      }}
      className="relative w-full"
    >
      <label htmlFor={id} className="sr-only">{t("search")}</label>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-[1.1rem] -translate-y-1/2 text-muted" />
      <input
        id={id}
        type="search"
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") setActive((index) => Math.min(index + 1, hits.length - 1));
          else if (event.key === "ArrowUp") setActive((index) => Math.max(index - 1, -1));
          else if (event.key === "Escape") setOpen(false);
        }}
        placeholder={t("searchPlaceholder")}
        className="eco-field !rounded-full !bg-white/90 !pl-11"
      />
      {open && hits.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="eco-card absolute inset-x-0 top-[calc(100%+0.4rem)] z-50 overflow-hidden p-1.5 shadow-xl">
          {hits.map((hit, index) => (
            <li key={hit.slug} id={`${id}-${index}`} role="option" aria-selected={index === active}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => go(storePath(`/product/${hit.slug}`))}
                className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left ${index === active ? "bg-[var(--eco-sage-soft)]" : "hover:bg-[var(--eco-cream)]"}`}
              >
                <span className="eco-placeholder relative size-10 shrink-0 overflow-hidden rounded-lg">
                  {hit.image && <Image src={mediaUrl(hit.image)} alt="" fill sizes="2.5rem" className="object-cover" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{hit.name}</span>
                  <span className="block truncate text-sm text-muted">{hit.category}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function StoreHeader({ announcement, signedIn }: { announcement: string | null; signedIn: boolean }) {
  const t = useTranslations("eco.header");
  const cart = useCart();
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);

  // Close the menu and search after moving to another page.
  const [shownOn, setShownOn] = useState(pathname);
  if (shownOn !== pathname) {
    setShownOn(pathname);
    setMenu(false);
    setSearch(false);
  }
  useEffect(() => {
    document.documentElement.style.overflow = menu ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [menu]);

  const links = [
    { href: storePath(), label: t("home") },
    { href: storePath("/shop"), label: t("shop") },
    { href: storePath("/categories"), label: t("categories") },
    { href: storePath("/offers"), label: t("offers") },
    { href: storePath("/bulk-orders"), label: t("bulk") },
    { href: storePath("/about"), label: t("about") },
    { href: storePath("/contact"), label: t("contact") },
  ];
  const isOn = (href: string) => (href === storePath() ? pathname === href : pathname.startsWith(href));
  const account = signedIn ? "/dashboard/eco-plates" : `/login?next=${encodeURIComponent(pathname)}`;
  const badge = cart.count > 99 ? "99+" : String(cart.count);

  return (
    <>
      {/* The way back to the main Kalai Business site, on every screen size. */}
      <div className="eco-no-print border-b border-[var(--line)] bg-[var(--eco-cream)]">
        <div className="eco-container flex min-h-9 items-center">
          <SiteLink href="/" className="inline-flex min-h-9 items-center gap-1.5 text-[0.86rem] font-medium text-[var(--eco-forest)] hover:underline hover:underline-offset-4">
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t("backToBusiness")}
          </SiteLink>
        </div>
      </div>
      {announcement && (
        <p className="bg-[var(--eco-forest)] px-4 py-2 text-center text-[0.86rem] font-medium text-[var(--eco-beige)]">{announcement}</p>
      )}
      <header className="eco-glass eco-no-print sticky top-0 z-40 border-x-0 border-t-0 !border-b-[var(--line)]">
        <div className="eco-container flex h-[4.5rem] items-center gap-3 lg:gap-6">
          <button type="button" onClick={() => setMenu(true)} aria-label={t("openMenu")} aria-expanded={menu} className="eco-icon-btn -ml-2 xl:hidden">
            <Menu aria-hidden="true" className="size-6" />
          </button>
          <SiteLink href={storePath()} aria-label={t("homeLabel")} className="shrink-0"><StoreLogo /></SiteLink>
          <nav aria-label={t("menu")} className="max-xl:hidden">
            <ul className="flex items-center gap-0.5">
              {links.slice(1).map((link) => (
                <li key={link.href}>
                  <SiteLink
                    href={link.href}
                    aria-current={isOn(link.href) ? "page" : undefined}
                    className={`rounded-full px-3 py-2 text-[0.95rem] font-medium whitespace-nowrap transition-colors ${isOn(link.href) ? "bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]" : "text-[var(--fg)] hover:text-[var(--eco-forest)]"}`}
                  >
                    {link.label}
                  </SiteLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto hidden w-full max-w-sm min-w-0 md:block xl:max-w-xs 2xl:max-w-sm"><SearchBox /></div>
          <div className="ml-auto flex items-center gap-0.5 md:ml-0">
            <button type="button" onClick={() => setSearch((value) => !value)} aria-label={t("search")} aria-expanded={search} className="eco-icon-btn md:hidden">
              <Search aria-hidden="true" className="size-5" />
            </button>
            <SiteLink href={storePath("/wishlist")} aria-label={t("wishlistCount", { count: cart.wishlist.size })} className="eco-icon-btn relative max-sm:hidden">
              <Heart aria-hidden="true" className="size-5" />
              {cart.wishlist.size > 0 && <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full bg-[var(--eco-red)]" />}
            </SiteLink>
            <SiteLink href={storePath("/cart")} aria-label={t("cartCount", { count: cart.count })} className="eco-icon-btn relative">
              <ShoppingBag aria-hidden="true" className="size-5" />
              {cart.count > 0 && (
                <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--eco-earth)] px-1 text-[0.7rem] font-bold text-white">{badge}</span>
              )}
            </SiteLink>
            <SiteLink href={account} aria-label={signedIn ? t("account") : t("signIn")} className="eco-icon-btn">
              <UserRound aria-hidden="true" className="size-5" />
            </SiteLink>
          </div>
        </div>
        {search && <div className="eco-container pb-3 md:hidden"><SearchBox autoFocus onDone={() => setSearch(false)} /></div>}
      </header>

      {menu && (
        <div className="fixed inset-0 z-[60] xl:hidden" role="dialog" aria-modal="true" aria-label={t("menu")}>
          <div aria-hidden="true" onClick={() => setMenu(false)} className="absolute inset-0 bg-[rgb(20_42_29/0.5)] backdrop-blur-sm" />
          <div className="eco-rise absolute inset-y-0 left-0 flex w-[min(21rem,88vw)] flex-col bg-[var(--eco-paper)] p-5 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <StoreLogo />
              <button type="button" onClick={() => setMenu(false)} aria-label={t("closeMenu")} className="eco-icon-btn"><X aria-hidden="true" className="size-6" /></button>
            </div>
            <SearchBox onDone={() => setMenu(false)} />
            <nav aria-label={t("menu")} className="mt-5 grow overflow-y-auto">
              <ul className="grid gap-1">
                {links.map((link) => (
                  <li key={link.href}>
                    <SiteLink href={link.href} aria-current={isOn(link.href) ? "page" : undefined}
                      className={`block rounded-2xl px-4 py-3 text-[1.05rem] font-medium ${isOn(link.href) ? "bg-[var(--eco-sage-soft)] text-[var(--eco-forest)]" : "hover:bg-[var(--eco-cream)]"}`}>
                      {link.label}
                    </SiteLink>
                  </li>
                ))}
                <li><SiteLink href={storePath("/wishlist")} className="block rounded-2xl px-4 py-3 text-[1.05rem] font-medium hover:bg-[var(--eco-cream)]">{t("wishlist")}</SiteLink></li>
                <li><SiteLink href={account} className="block rounded-2xl px-4 py-3 text-[1.05rem] font-medium hover:bg-[var(--eco-cream)]">{signedIn ? t("account") : t("signIn")}</SiteLink></li>
              </ul>
            </nav>
            <SiteLink href="/" className="mt-4 text-sm text-muted underline underline-offset-4">{t("backToAgency")}</SiteLink>
          </div>
        </div>
      )}

      {/* Phones: the cart is always one tap away. */}
      <nav aria-label={t("quickMenu")} className="eco-glass eco-no-print fixed inset-x-0 bottom-0 z-40 border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] sm:hidden">
        <ul className="grid grid-cols-5">
          {[
            { href: storePath(), label: t("home"), icon: Home },
            { href: storePath("/categories"), label: t("categories"), icon: LayoutGrid },
            { href: storePath("/wishlist"), label: t("wishlist"), icon: Heart },
            { href: storePath("/cart"), label: t("cart"), icon: ShoppingBag, count: cart.count },
            { href: account, label: signedIn ? t("account") : t("signIn"), icon: UserRound },
          ].map(({ href, label, icon: Icon, count }) => (
            <li key={label}>
              <SiteLink href={href} aria-current={isOn(href) ? "page" : undefined}
                className={`relative flex flex-col items-center gap-0.5 py-2 text-[0.7rem] font-medium ${isOn(href) ? "text-[var(--eco-forest)]" : "text-muted"}`}>
                <Icon aria-hidden="true" className="size-5" />
                {label}
                {Boolean(count) && <span className="absolute top-1 left-[calc(50%+0.4rem)] grid h-4 min-w-4 place-items-center rounded-full bg-[var(--eco-earth)] px-1 text-[0.62rem] font-bold text-white">{badge}</span>}
              </SiteLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
