import { useLocale } from "next-intl";

/** Formats rupees with Indian grouping (1,00,000), leaving out the paise when there are none. */
export function useMoney() {
  const locale = useLocale();
  return (amount: number) =>
    new Intl.NumberFormat(`${locale}-IN`, {
      style: "currency", currency: "INR", minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2,
    }).format(amount);
}
