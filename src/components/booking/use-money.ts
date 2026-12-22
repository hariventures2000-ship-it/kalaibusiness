import { useLocale } from "next-intl";
import { formatMoney } from "@/lib/money";

export function useMoney() {
  const locale = useLocale();
  return (amount: number | string) => formatMoney(locale, amount);
}
