import type { Metadata } from "next";
import type { ReactNode } from "react";

import { manrope } from "@/app/fonts/manrope";
import { SITE } from "@/shared/config/site";
import "@/app/globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: SITE.name,
  robots: { index: true, follow: true },
};

export default function RootRedirectLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru">
      <body className={`${manrope.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}
