"use client";

import { useTranslations } from "next-intl";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { clearMyCart, mergeGuestCart, quoteGuestCart, quoteMyCart, setCartQuantity, toggleWishlist } from "@/actions/eco";
import { usePathname, useRouter } from "@/i18n/navigation";
import { emptyQuote, type CartItem, type Quote } from "@/lib/eco/types";

const STORAGE = "kalai-eco-cart";

interface CartContext {
  signedIn: boolean;
  quote: Quote;
  count: number;
  loading: boolean;
  coupon: string;
  pincode: string;
  /** Adds packs. Returns false (and shows why) when the database refuses. */
  add: (variantId: string, quantity: number) => Promise<boolean>;
  setQuantity: (variantId: string, quantity: number) => Promise<boolean>;
  clear: () => Promise<void>;
  applyCoupon: (code: string) => Promise<void>;
  checkPincode: (pin: string) => Promise<void>;
  refresh: () => Promise<void>;
  wishlist: Set<string>;
  toggleWish: (productId: string) => Promise<void>;
  notify: (message: string, tone?: "good" | "bad") => void;
  goToSignIn: () => void;
}

const Context = createContext<CartContext | null>(null);

export function useCart(): CartContext {
  const value = use(Context);
  if (!value) throw new Error("useCart needs CartProvider");
  return value;
}

/** The guest cart lives in this browser only. Bad data is dropped rather than trusted. */
function readGuest(): CartItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CartItem => typeof item?.variant_id === "string" && /^[0-9a-f-]{36}$/i.test(item.variant_id) && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 10000)
      .slice(0, 60);
  } catch {
    return [];
  }
}
const writeGuest = (items: CartItem[]) => {
  try {
    if (items.length) localStorage.setItem(STORAGE, JSON.stringify(items));
    else localStorage.removeItem(STORAGE);
  } catch {
    // Private browsing without storage: the cart lasts for this visit.
  }
};

export function CartProvider({ signedIn, wishlist: initialWishlist, children }: { signedIn: boolean; wishlist: string[]; children: ReactNode }) {
  const t = useTranslations("eco");
  const errors = useTranslations("errors");
  const router = useRouter();
  const pathname = usePathname();
  const [quote, setQuote] = useState<Quote>(emptyQuote);
  const [guest, setGuest] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [coupon, setCoupon] = useState("");
  const [pincode, setPincode] = useState("");
  const [wishlist, setWishlist] = useState(() => new Set(initialWishlist));
  const [toast, setToast] = useState<{ message: string; tone: "good" | "bad"; id: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const notify = useCallback((message: string, tone: "good" | "bad" = "good") => {
    clearTimeout(timer.current);
    setToast({ message, tone, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), 4200);
  }, []);
  const explain = useCallback((code: string) => errors(errors.has(code) ? code : "GENERIC"), [errors]);

  const load = useCallback(async (items: CartItem[], code: string, pin: string) => {
    setLoading(true);
    const result = signedIn ? await quoteMyCart(code || undefined, pin || undefined) : await quoteGuestCart(items, code || undefined, pin || undefined);
    setLoading(false);
    if (result.ok) setQuote(result.quote);
    return result;
  }, [signedIn]);

  // First visit: move a guest cart into the account after sign-in, then price the cart.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const items = readGuest();
      if (signedIn && items.length) {
        const merged = await mergeGuestCart(items);
        if (merged.ok) writeGuest([]);
      }
      if (cancelled) return;
      setGuest(signedIn ? [] : items);
      await load(signedIn ? [] : items, "", "");
    })();
    return () => {
      cancelled = true;
    };
  }, [signedIn, load]);

  const count = signedIn
    ? quote.lines.reduce((sum, line) => sum + line.quantity, 0)
    : guest.reduce((sum, item) => sum + item.quantity, 0);

  const setQuantity = useCallback(async (variantId: string, quantity: number) => {
    if (signedIn) {
      const result = await setCartQuantity(variantId, quantity);
      if (!result.ok) {
        notify(explain(result.code), "bad");
        await load([], coupon, pincode);
        return false;
      }
      await load([], coupon, pincode);
      return true;
    }
    const next = guest.filter((item) => item.variant_id !== variantId);
    if (quantity > 0) next.push({ variant_id: variantId, quantity });
    const result = await load(next, coupon, pincode);
    if (!result.ok) {
      notify(explain(result.code), "bad");
      return false;
    }
    const issue = result.quote.issues.find((item) => item.variant_id === variantId);
    if (issue && quantity > 0) {
      notify(explain(issue.code), "bad");
      // Keep what was there before; the database said no.
      await load(guest, coupon, pincode);
      return false;
    }
    setGuest(next);
    writeGuest(next);
    return true;
  }, [signedIn, guest, coupon, pincode, load, notify, explain]);

  const add = useCallback(async (variantId: string, quantity: number) => {
    const current = signedIn
      ? quote.lines.find((line) => line.variant_id === variantId)?.quantity ?? 0
      : guest.find((item) => item.variant_id === variantId)?.quantity ?? 0;
    const ok = await setQuantity(variantId, current + quantity);
    if (ok) notify(t("cart.added"));
    return ok;
  }, [signedIn, quote.lines, guest, setQuantity, notify, t]);

  const clear = useCallback(async () => {
    if (signedIn) await clearMyCart();
    setGuest([]);
    writeGuest([]);
    await load([], coupon, pincode);
  }, [signedIn, coupon, pincode, load]);

  const applyCoupon = useCallback(async (code: string) => {
    const clean = code.trim().toUpperCase();
    setCoupon(clean);
    const result = await load(guest, clean, pincode);
    if (result.ok && clean) {
      const problem = result.quote.coupon?.error;
      notify(problem ? explain(problem) : t("cart.couponApplied"), problem ? "bad" : "good");
    }
  }, [guest, pincode, load, notify, explain, t]);

  const checkPincode = useCallback(async (pin: string) => {
    setPincode(pin);
    await load(guest, coupon, pin);
  }, [guest, coupon, load]);

  const refresh = useCallback(async () => {
    await load(guest, coupon, pincode);
  }, [guest, coupon, pincode, load]);

  const goToSignIn = useCallback(() => {
    router.push({ pathname: "/login", query: { next: pathname } });
  }, [router, pathname]);

  const toggleWish = useCallback(async (productId: string) => {
    if (!signedIn) {
      notify(t("wishlist.signIn"), "bad");
      goToSignIn();
      return;
    }
    const result = await toggleWishlist(productId);
    if (!result.ok) {
      notify(explain(result.code), "bad");
      return;
    }
    setWishlist((current) => {
      const next = new Set(current);
      if (result.saved) next.add(productId);
      else next.delete(productId);
      return next;
    });
    notify(result.saved ? t("wishlist.saved") : t("wishlist.removed"));
  }, [signedIn, notify, explain, t, goToSignIn]);

  const value = useMemo<CartContext>(() => ({
    signedIn, quote, count, loading, coupon, pincode, add, setQuantity, clear, applyCoupon, checkPincode, refresh, wishlist, toggleWish, notify, goToSignIn,
  }), [signedIn, quote, count, loading, coupon, pincode, add, setQuantity, clear, applyCoupon, checkPincode, refresh, wishlist, toggleWish, notify, goToSignIn]);

  return (
    <Context value={value}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-[80] flex justify-center px-4 sm:bottom-6">
        {toast && (
          <p
            key={toast.id}
            className={`eco-rise pointer-events-auto max-w-md rounded-2xl px-5 py-3 text-[0.95rem] font-medium shadow-[0_18px_40px_-18px_rgb(20_42_29/0.6)] ${
              toast.tone === "good" ? "bg-[var(--eco-forest)] text-white" : "bg-[var(--eco-red)] text-white"
            }`}
          >
            {toast.message}
          </p>
        )}
      </div>
    </Context>
  );
}
