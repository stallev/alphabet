import Link from "next/link";
import { notFound } from "next/navigation";

import { listGames } from "@/games/registry";
import { SITE } from "@/shared/config/site";
import { ACTIVE_LOCALES, type ActiveLocale } from "@/shared/domain/locale";
import { getDictionaryByLocale } from "@/shared/i18n/server";
import { buildMetadata } from "@/shared/seo/build-metadata";

import { AboutCircle } from "../_components/AboutCircle";
import { GameGrid } from "../_components/GameGrid";
import { HomeFaq } from "../_components/HomeFaq";
import { HomeJsonLd } from "../_components/HomeJsonLd";
import { HomeSection } from "../_components/HomeSection";
import { HowToPlay } from "../_components/HowToPlay";
import { SiteFooter } from "../_components/SiteFooter";
import { SiteHeader } from "../_components/SiteHeader";

function asLocale(value: string): ActiveLocale | null {
  return ACTIVE_LOCALES.includes(value as ActiveLocale) ? (value as ActiveLocale) : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale = asLocale(raw);
  if (!locale) return {};
  const dictionary = getDictionaryByLocale(locale);

  const fullTitle = `${SITE.name} — ${dictionary.site.tagline}`;

  return {
    ...buildMetadata({
      locale,
      path: `/${locale}`,
      title: fullTitle,
      description: dictionary.site.description,
      alternates: {
        languages: {
          ru: "/ru",
          en: "/en",
          "x-default": "/ru",
        },
      },
    }),
    title: { absolute: fullTitle },
  };
}

export default async function LocalizedHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  const locale = asLocale(raw);
  if (!locale) notFound();
  const dictionary = getDictionaryByLocale(locale);
  const games = listGames();

  return (
    <>
      <a
        href="#main"
        className="fixed left-4 top-4 z-50 -translate-y-20 rounded-ctl bg-surface px-4 py-2 text-sm font-semibold text-fg shadow-card transition-transform focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-focus"
      >
        {dictionary.nav.skipToContent}
      </a>
      <SiteHeader locale={locale} />
      <main id="main" className="pb-12 pt-6 md:pt-8">
        <section className="mx-auto max-w-[1120px] px-4 pb-8 md:px-6 md:pb-10 xl:px-8">
          <h1 className="max-w-3xl text-balance text-2xl font-extrabold tracking-tight text-fg md:text-3xl">
            {dictionary.site.tagline}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-fg-muted md:text-lg">
            {dictionary.home.heroLead}
          </p>
          <Link
            href="#games"
            className="mt-5 inline-flex h-14 min-h-14 items-center justify-center rounded-ctl bg-accent px-5 text-base font-bold text-accent-fg shadow-card transition-transform duration-100 hover:brightness-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {dictionary.home.heroCta}
          </Link>
        </section>
        <HomeSection id="games" title={dictionary.catalog.title}>
          <p className="mt-3 max-w-2xl text-sm text-fg-muted">
            {dictionary.home.catalogIntro}
          </p>
          {games.length === 0 ? (
            <div className="mx-auto mt-6 max-w-lg text-center">
              <p className="text-lg font-semibold text-fg">{dictionary.catalog.empty}</p>
              <p className="mt-2 text-sm text-fg-muted">{dictionary.site.description}</p>
            </div>
          ) : (
            <GameGrid games={games} locale={locale} />
          )}
        </HomeSection>
        <HowToPlay t={dictionary} />
        <AboutCircle t={dictionary} />
        <HomeFaq t={dictionary} />
        <HomeJsonLd locale={locale} games={games} />
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
