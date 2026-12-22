import "server-only";
import { getFormatter, getLocale } from "next-intl/server";

/** Date, number, and money formats used everywhere, in India time and rupees. */
export async function getShow() {
  const format = await getFormatter();
  const region = `${await getLocale()}-IN`;
  return {
    date: (value: string | Date) => format.dateTime(new Date(value), { dateStyle: "medium" }),
    time: (value: string | Date) => format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" }),
    money: (value: number | string) =>
      new Intl.NumberFormat(region, { style: "currency", currency: "INR", minimumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2, maximumFractionDigits: 2 }).format(Number(value)),
    count: (value: number) => new Intl.NumberFormat(region).format(value),
  };
}

/** Start of today in India, and the same moment a number of days later. */
export function indiaDay(offset = 0): Date {
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  return new Date(Date.parse(`${today}T00:00:00+05:30`) + offset * 86_400_000);
}

/** The value a date field needs: India's calendar date for this moment. */
export const indiaDate = (value: Date) => new Date(value.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
