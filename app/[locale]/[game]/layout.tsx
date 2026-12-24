import type { ReactNode } from "react";

import { GAME_ENTRIES } from "@/games/registry";
import { ACTIVE_LOCALES, type ActiveLocale } from "@/shared/domain/locale";

export const dynamicParams = false;

export function generateStaticParams(): { locale: ActiveLocale; game: string }[] {
  return ACTIVE_LOCALES.flatMap((locale) =>
    GAME_ENTRIES.map((entry) => ({ locale, game: entry.manifest.slug })),
  );
}

export default function GameRouteLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-bg">{children}</div>;
}
