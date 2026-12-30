"use client";

import { useLenis } from "lenis/react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useRef, useState, type KeyboardEvent } from "react";
import { getBusiness, type BusinessSlug } from "@/data/businesses";
import { Reveal } from "../ui/Reveal";

/** Photo grid; each photo opens in a larger viewer with keyboard support. */
export function Gallery({ slug }: { slug: BusinessSlug }) {
  const t = useTranslations("business");
  const captions = t.raw(`${slug}.gallery`) as string[];
  const images = getBusiness(slug).gallery.map((src, index) => ({ src, alt: captions[index] }));
  const dialog = useRef<HTMLDialogElement>(null);
  const lenis = useLenis();
  const [current, setCurrent] = useState<number | null>(null);
  const shown = current === null ? null : images[current];

  function open(index: number) {
    setCurrent(index);
    dialog.current?.showModal();
    lenis?.stop();
  }

  const step = (by: number) => setCurrent((index) => ((index ?? 0) + by + images.length) % images.length);

  function handleKeys(event: KeyboardEvent) {
    if (event.key === "ArrowRight") step(1);
    if (event.key === "ArrowLeft") step(-1);
  }

  const control = "grid size-12 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/30";

  return (
    <>
      <ul className="grid auto-rows-[10rem] grid-cols-2 gap-3 sm:auto-rows-[14rem] sm:gap-4 lg:auto-rows-[17rem] lg:grid-cols-4">
        {images.map(({ src, alt }, index) => (
          <Reveal key={alt} as="li" delay={index * 0.07} className={index === 0 ? "col-span-2 row-span-2" : undefined}>
            <button
              type="button"
              onClick={() => open(index)}
              aria-label={t("galleryLarger", { alt })}
              className="group relative block size-full overflow-hidden rounded-2xl sm:rounded-3xl"
            >
              <Image
                src={src}
                alt=""
                fill
                placeholder="blur"
                sizes={index === 0 ? "(min-width: 64rem) 40rem, 100vw" : "(min-width: 64rem) 20rem, 50vw"}
                className="object-cover transition-transform duration-1000 ease-out-soft group-hover:scale-108"
              />
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-[inherit] border border-white/15 transition-colors duration-500 group-hover:border-accent"
              />
            </button>
          </Reveal>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label={t("galleryViewer")}
        onKeyDown={handleKeys}
        onClose={() => {
          setCurrent(null);
          lenis?.start();
        }}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        className="m-auto w-[min(94vw,70rem)] max-w-none overflow-hidden rounded-3xl keep-dark border border-white/15 bg-ink p-0 text-white backdrop:bg-ink/85 backdrop:backdrop-blur-md"
      >
        {shown && (
          <>
            <div className="relative h-[min(68svh,46rem)]">
              <Image key={shown.alt} src={shown.src} alt={shown.alt} fill placeholder="blur" sizes="94vw" className="object-contain" />
            </div>
            <div className="flex items-center justify-between gap-4 p-4 sm:px-6">
              <p aria-live="polite" className="text-base text-muted">{shown.alt}</p>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => step(-1)} aria-label={t("galleryPrevious")} className={control}>
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </button>
                <button type="button" onClick={() => step(1)} aria-label={t("galleryNext")} className={control}>
                  <ArrowRight aria-hidden="true" className="size-5" />
                </button>
                <button type="button" onClick={() => dialog.current?.close()} aria-label={t("galleryClose")} className={control}>
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
