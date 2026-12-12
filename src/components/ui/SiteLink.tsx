"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLenis } from "lenis/react";
import type { ComponentProps, MouseEvent } from "react";

type SiteLinkProps = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

/**
 * Internal link. Links to a section of the current page glide there;
 * everything else is ordinary client-side navigation.
 */
export function SiteLink({ href, onClick, ...props }: SiteLinkProps) {
  const pathname = usePathname();
  const lenis = useLenis();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const [path, hash] = href.split("#");
    if ((path || pathname) !== pathname) return;
    const target = hash ? document.getElementById(hash) : null;
    if (hash && !target) return;

    event.preventDefault();
    window.history.pushState(null, "", href);
    // Next frame, so a menu that is closing has released the page before it scrolls.
    requestAnimationFrame(() => {
      if (lenis) lenis.scrollTo(target ?? 0);
      else if (target) target.scrollIntoView();
      else window.scrollTo(0, 0);
      target?.focus({ preventScroll: true });
    });
  }

  return <Link href={href} onClick={handleClick} {...props} />;
}
