"use client";

import { Flag, LoaderCircle, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useActionState, useState, useTransition } from "react";
import { reportReview, submitReview } from "@/actions/eco";
import type { ProductImage as Img } from "@/lib/eco/types";
import type { FormState } from "@/lib/form";
import { mediaUrl } from "@/lib/supabase/config";
import { ProductImage } from "./Bits";
import { useCart } from "./CartProvider";
import { Notice, Submit } from "./Forms";

/** Main picture with thumbnails. A chosen pack shows its own picture when it has one. */
export function Gallery({ images, name, focus }: { images: Img[]; name: string; focus?: string | null }) {
  const t = useTranslations("eco.product");
  const [index, setIndex] = useState(0);
  const preferred = focus ? images.findIndex((image) => image.variant_id === focus) : -1;
  const current = images[preferred >= 0 && index === 0 ? preferred : index] ?? null;
  return (
    <div className="grid gap-3">
      <div className="relative aspect-square overflow-hidden rounded-[1.5rem] bg-[var(--eco-beige)]">
        <ProductImage path={current?.path ?? null} alt={current?.alt || name} sizes="(min-width: 1024px) 40rem, 100vw" priority />
      </div>
      {images.length > 1 && (
        <ul className="eco-scroll-x flex gap-2.5 overflow-x-auto pb-1" aria-label={t("pictures")}>
          {images.map((image, i) => (
            <li key={image.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={t("picture", { number: i + 1 })}
                aria-current={current?.id === image.id ? "true" : undefined}
                className={`relative block size-20 overflow-hidden rounded-xl border-2 ${current?.id === image.id ? "border-[var(--eco-forest)]" : "border-transparent opacity-75 hover:opacity-100"}`}
              >
                <Image src={mediaUrl(image.path)} alt="" fill sizes="5rem" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ReviewForm({ productId }: { productId: string }) {
  const t = useTranslations("eco.reviews");
  const cart = useCart();
  const [state, action] = useActionState<FormState, FormData>(submitReview, {});
  const [rating, setRating] = useState(0);
  if (!cart.signedIn) {
    return (
      <p className="text-muted">
        {t("signInFirst")} <button type="button" onClick={cart.goToSignIn} className="font-semibold text-[var(--eco-forest)] underline underline-offset-4">{t("signIn")}</button>
      </p>
    );
  }
  if (state.ok) return <Notice success={t("thanks")} />;
  return (
    <form action={action} noValidate className="grid gap-4">
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="rating" value={rating || ""} />
      <fieldset>
        <legend className="mb-1.5 font-medium">{t("yourRating")}</legend>
        <div className="flex gap-1" role="radiogroup" aria-label={t("yourRating")}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={t("stars", { count: n })} onClick={() => setRating(n)}
              className="rounded-lg p-1 text-[var(--eco-earth)] hover:bg-[var(--eco-earth-soft)]">
              <Star aria-hidden="true" className={`size-7 ${n <= rating ? "fill-current" : "opacity-40"}`} />
            </button>
          ))}
        </div>
        {state.errors?.rating && <p className="mt-1 text-[var(--eco-red)]">{t("chooseRating")}</p>}
      </fieldset>
      <div>
        <label htmlFor="review-title" className="mb-1.5 block font-medium">{t("titleLabel")}</label>
        <input id="review-title" name="title" maxLength={120} defaultValue={state.values?.title} className="eco-field" />
      </div>
      <div>
        <label htmlFor="review-body" className="mb-1.5 block font-medium">{t("bodyLabel")}</label>
        <textarea id="review-body" name="body" rows={4} maxLength={2000} defaultValue={state.values?.body} aria-invalid={state.errors?.body ? true : undefined} className="eco-field" />
        {state.errors?.body && <p className="mt-1 text-[var(--eco-red)]">{t("bodyTooShort")}</p>}
      </div>
      <Notice code={state.code === "CHECK_FIELDS" ? undefined : state.code} />
      <div><Submit>{t("submit")}</Submit></div>
      <p className="text-sm text-muted">{t("moderation")}</p>
    </form>
  );
}

export function ReportButton({ reviewId }: { reviewId: string }) {
  const t = useTranslations("eco.reviews");
  const cart = useCart();
  const [done, setDone] = useState(false);
  const [working, start] = useTransition();
  if (done) return <span className="text-sm text-muted">{t("reported")}</span>;
  return (
    <button
      type="button"
      disabled={working}
      onClick={() => start(async () => {
        const result = await reportReview(reviewId);
        if (result.ok) setDone(true);
        else if (result.code === "SIGN_IN_REQUIRED") cart.goToSignIn();
        else cart.notify(t("reportFailed"), "bad");
      })}
      className="inline-flex items-center gap-1 text-sm text-muted hover:text-[var(--eco-red)]"
    >
      {working ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Flag aria-hidden="true" className="size-3.5" />} {t("report")}
    </button>
  );
}
