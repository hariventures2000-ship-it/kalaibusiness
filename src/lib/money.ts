/** Formats rupees with Indian grouping (1,00,000), leaving out the paise when there are none. */
export function formatMoney(locale: string, value: number | string): string {
  const amount = Number(value);
  return new Intl.NumberFormat(`${locale}-IN`, {
    style: "currency", currency: "INR", minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2,
  }).format(amount);
}
