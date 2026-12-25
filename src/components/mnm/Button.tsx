import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { Icon } from "./Icon";

type Props = { href: string; children: ReactNode; kind?: "solid" | "dark" | "line" };

export function Button({ href, children, kind = "solid" }: Props) {
  const className = `mnm-btn mnm-btn--${kind}`;
  const inner = (
    <>
      <span>{children}</span>
      <span className="mnm-btn-icon" aria-hidden="true">
        <Icon name="out" />
        <Icon name="out" />
      </span>
    </>
  );
  if (href.startsWith("/")) {
    return (
      <Link className={className} href={href}>
        {inner}
      </Link>
    );
  }
  const newTab = href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {};
  return (
    <a className={className} href={href} {...newTab}>
      {inner}
    </a>
  );
}
