import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { ACTIVE_LOCALES, type ActiveLocale } from "@/shared/domain/locale";

export const dynamicParams = false;

export function generateStaticParams(): { locale: ActiveLocale }[] {
  return ACTIVE_LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}): Promise<ReactNode> {
  const { locale } = await params;
  if (!ACTIVE_LOCALES.includes(locale as ActiveLocale)) {
    notFound();
  }
  return children;
}
