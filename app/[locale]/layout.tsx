import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { GoogleAnalytics } from "@next/third-parties/google";

import { manrope } from "@/app/fonts/manrope";
import { Toaster } from "@/shared/ui/Toaster";
import { I18nProvider } from "@/shared/i18n/I18nProvider";
import { getDictionaryByLocale } from "@/shared/i18n/server";
import { ACTIVE_LOCALES, type ActiveLocale } from "@/shared/domain/locale";
import { SITE } from "@/shared/config/site";
import "@/app/globals.css";

export const dynamicParams = false;

export function generateStaticParams(): { locale: ActiveLocale }[] {
  return ACTIVE_LOCALES.map((locale) => ({ locale }));
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: SITE.name,
    template: `%s — ${SITE.name}`,
  },
  robots: SITE.indexable
    ? { index: true, follow: true }
    : { index: false, follow: false },
  openGraph: {
    type: "website",
    siteName: SITE.name,
    url: SITE.url,
  },
  twitter: {
    card: "summary_large_image",
    ...(SITE.twitter ? { site: SITE.twitter, creator: SITE.twitter } : {}),
  },
  verification: {
    google: "hfUfm63J8LQu36epeUhZEHXJY7D5lMm1Fo07mWbKt9I",
  },
};

export default async function PublicLocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale: raw } = await params;
  if (!ACTIVE_LOCALES.includes(raw as ActiveLocale)) {
    notFound();
  }
  const locale = raw as ActiveLocale;
  const dictionary = getDictionaryByLocale(locale);

  return (
    <html lang={locale}>
      <body className={`${manrope.variable} font-sans antialiased`}>
        <I18nProvider locale={locale} dictionary={dictionary}>
          {children}
        </I18nProvider>
        <Toaster />
      </body>
      {process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID && (
        <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID} />
      )}
    </html>
  );
}
