import { useTranslations } from "next-intl";

export default function Loading() {
  const t = useTranslations("common");
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">{t("loading")}</span>
      <div className="h-9 w-56 rounded-xl bg-white/10" />
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((key) => <div key={key} className="h-24 rounded-2xl bg-white/6" />)}</div>
      <div className="mt-6 h-72 rounded-2xl bg-white/6" />
    </div>
  );
}
