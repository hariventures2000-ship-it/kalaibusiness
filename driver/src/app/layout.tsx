import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { Archivo, Noto_Sans_Tamil } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const tamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-tamil", display: "swap", preload: false });

export const viewport: Viewport = { themeColor: "#0a0d1f", colorScheme: "dark" };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  return { title: { default: t("appName"), template: `%s | ${t("appName")}` }, robots: { index: false, follow: false } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { common, errors, auth, trip } = await getMessages();
  const { location } = trip as { location: Record<string, string> };
  return (
    <html lang={await getLocale()} className={`${archivo.variable} ${tamil.variable}`}>
      <body>
        {/* Only the words that interactive parts need are sent to the browser. */}
        <NextIntlClientProvider messages={{ common, errors, auth, trip: { location } }}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
