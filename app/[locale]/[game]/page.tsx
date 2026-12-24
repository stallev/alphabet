import type { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { type Locale } from "@/shared/domain/locale";
import type { ActiveLocale } from "@/shared/game-kit/manifest";
import { SITE } from "@/shared/config/site";
import {
  assertValidRegistry,
  GAME_ENTRIES,
  getGameEntry,
} from "@/games/registry";
import { buildMetadata } from "@/shared/seo/build-metadata";

import { ComingSoon } from "./ComingSoon";

function asLocale(value: string): ActiveLocale | null {
  return value === "ru" || value === "en" ? value : null;
}

export const dynamicParams = false;
export const dynamic = "force-static";

export function generateStaticParams(): { locale: ActiveLocale; game: string }[] {
  assertValidRegistry(GAME_ENTRIES);
  return (["ru", "en"] as const).flatMap((locale) =>
    GAME_ENTRIES.map((entry) => ({ locale, game: entry.manifest.slug })),
  );
}

export async function generateMetadata(
  { params }: { params: Promise<{ locale: string; game: string }> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const { locale: rawLocale, game: slug } = await params;
  const locale = asLocale(rawLocale);
  const entry = getGameEntry(slug);
  if (!locale || !entry) {
    return {};
  }

  const { manifest } = entry;
  const parentMeta = await parent;
  const images = parentMeta.openGraph?.images;

  return buildMetadata({
    locale,
    path: `/${locale}/${slug}`,
    title: manifest.title[locale],
    description: manifest.description[locale],
    alternates: {
      languages: {
        ru: `/ru/${slug}`,
        en: `/en/${slug}`,
        "x-default": `/ru/${slug}`,
      },
    },
    robots:
      manifest.status === "coming-soon"
        ? { index: false, follow: false }
        : SITE.indexable
          ? { index: true, follow: true }
          : { index: false, follow: false },
    images,
  });
}

export default async function LocalizedGamePage({
  params,
}: {
  params: Promise<{ locale: string; game: string }>;
}): Promise<ReactNode> {
  const { locale: rawLocale, game: slug } = await params;
  const locale = asLocale(rawLocale);
  const entry = getGameEntry(slug);

  if (!locale || !entry) {
    notFound();
  }

  if (entry.manifest.status === "coming-soon") {
    return <ComingSoon manifest={entry.manifest} />;
  }

  if (!entry.loadPage) {
    notFound();
  }

  const { default: Page } = await entry.loadPage();
  return <Page locale={locale as Locale} />;
}
