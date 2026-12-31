import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { Archivo, Noto_Sans_Tamil } from "next/font/google";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import "./globals.css";

const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });
const tamil = Noto_Sans_Tamil({ subsets: ["tamil"], variable: "--font-tamil", display: "swap", preload: false });

export const viewport: Viewport = { themeColor: "#0a0d1f", colorScheme: "dark light" };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  return { title: { default: t("appName"), template: `%s | ${t("appName")}` }, robots: { index: false, follow: false } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { common, errors, auth, tracking } = await getMessages();
  return (
    // The light or dark choice from the header switch, so the page is drawn in it from the first paint.
    <html lang={await getLocale()} data-theme={(await cookies()).get("theme")?.value === "light" ? "light" : "dark"} className={`${archivo.variable} ${tamil.variable}`}>
      <body>
        {/* Only the words that interactive parts need are sent to the browser. */}
        <NextIntlClientProvider messages={{ common, errors, auth, tracking }}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
