import type { ReactNode } from "react";

export default function ConstructionTemplate({ children }: { children: ReactNode }) {
  return <div className="mnm-page-enter">{children}</div>;
}
