import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { getGameEntry, listGames } from "@/games/registry";
import { alphabetRules } from "@/games/alphabet/rules";
import { timelineRules } from "@/games/timeline/rules";
import { SITE } from "@/shared/config/site";
import { ACTIVE_LOCALES, type ActiveLocale } from "@/shared/domain/locale";
import { getDictionaryByLocale } from "@/shared/i18n/server";
import { buildMetadata } from "@/shared/seo/build-metadata";
import { SiteFooter } from "@/app/_components/SiteFooter";
import { SiteHeader } from "@/app/_components/SiteHeader";

const RULES_BY_SLUG = {
  alphabet: alphabetRules,
  timeline: timelineRules,
} as const;

type RulesSlug = keyof typeof RULES_BY_SLUG;

function asLocale(value: string): ActiveLocale | null {
  return ACTIVE_LOCALES.includes(value as ActiveLocale) ? (value as ActiveLocale) : null;
}

function hasRules(slug: string): slug is RulesSlug {
  return slug in RULES_BY_SLUG;
}

export const dynamicParams = false;
export const dynamic = "force-static";

export function generateStaticParams(): { locale: ActiveLocale; game: string }[] {
  return (["ru", "en"] as const).flatMap((locale) =>
    listGames()
      .filter((game) => hasRules(game.slug))
      .map((game) => ({ locale, game: game.slug })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; game: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale, game: slug } = await params;
  const locale = asLocale(rawLocale);
  const entry = getGameEntry(slug);
  if (!locale || !entry || !hasRules(slug)) return {};

  const title =
    locale === "ru"
      ? `Правила — ${entry.manifest.title[locale]}`
      : `Rules — ${entry.manifest.title[locale]}`;

  return buildMetadata({
    locale,
    path: `/${locale}/${slug}/rules`,
    title,
    description:
      locale === "ru"
        ? `Правила игры «${entry.manifest.title[locale]}» на Circle: как играть, очки, ходы и завершение партии.`
        : `Rules for ${entry.manifest.title[locale]} on Circle: how to play, scoring, turns and how a round ends.`,
    alternates: {
      languages: {
        ru: `/ru/${slug}/rules`,
        en: `/en/${slug}/rules`,
        "x-default": `/ru/${slug}/rules`,
      },
    },
    robots: SITE.indexable ? { index: true, follow: true } : { index: false, follow: false },
  });
}

export default async function GameRulesPage({
  params,
}: {
  params: Promise<{ locale: string; game: string }>;
}): Promise<ReactNode> {
  const { locale: rawLocale, game: slug } = await params;
  const locale = asLocale(rawLocale);
  const entry = getGameEntry(slug);
  if (!locale || !entry || !hasRules(slug)) notFound();

  const t = getDictionaryByLocale(locale);
  const rules = RULES_BY_SLUG[slug];
  const gameName = entry.manifest.title[locale];
  const playHref = `/${locale}/${slug}`;
  const backHref = `/${locale}#games`;

  return (
    <>
      <SiteHeader locale={locale} />
      <main className="mx-auto max-w-[1120px] px-4 py-8 md:px-6 md:py-10 xl:px-8">
        <nav aria-label={locale === "ru" ? "Хлебные крошки" : "Breadcrumb"} className="mb-6">
          <ol className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
            <li>
              <Link href={`/${locale}`} className="rounded-ctl hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                {t.nav.home}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href={backHref} className="rounded-ctl hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
                {t.catalog.title}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="font-semibold text-fg">{gameName}</li>
          </ol>
        </nav>

        <div className="max-w-3xl">
          <p className="text-sm font-semibold text-primary">{t.catalog.rules}</p>
          <h1 className="mt-2 text-balance text-2xl font-extrabold tracking-tight text-fg md:text-3xl">
            {gameName}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-fg-muted md:text-lg">
            {rules.intro[locale]}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={playHref}
              className="inline-flex h-12 min-h-12 items-center justify-center rounded-ctl bg-accent px-5 text-base font-bold text-accent-fg shadow-card transition-transform duration-100 hover:brightness-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
            >
              {t.catalog.play}
            </Link>
            <Link
              href={backHref}
              className="inline-flex h-12 min-h-12 items-center justify-center rounded-ctl border border-border bg-surface px-5 text-base font-semibold text-fg transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {t.catalog.title}
            </Link>
          </div>
        </div>

        <div className="mt-10 grid gap-4 md:gap-6">
          {rules.sections.map((section, index) => (
            <section
              key={section.id}
              aria-labelledby={`rule-${section.id}`}
              className="rounded-card border border-border bg-surface p-5 shadow-card md:p-6"
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-sm font-bold tabular-nums text-fg"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h2 id={`rule-${section.id}`} className="text-lg font-bold text-fg md:text-xl">
                    {section.title[locale]}
                  </h2>
                  {section.lead ? (
                    <p className="mt-2 text-sm leading-relaxed text-fg-muted md:text-base">
                      {section.lead[locale]}
                    </p>
                  ) : null}
                </div>
              </div>
              <ul className="mt-4 grid gap-3 pl-11">
                {section.items.map((item) => (
                  <li key={item[locale]} className="text-sm leading-relaxed text-fg-muted md:text-base">
                    {item[locale]}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="mt-10 rounded-card border border-border bg-surface-muted p-5 md:p-6">
          <p className="text-base font-bold text-fg">
            {locale === "ru" ? "Готовы играть?" : "Ready to play?"}
          </p>
          <p className="mt-2 text-sm text-fg-muted md:text-base">
            {locale === "ru"
              ? "Откройте игру на общем экране, выберите команды и начните партию."
              : "Open the game on a shared screen, set up teams and start the round."}
          </p>
          <Link
            href={playHref}
            className="mt-4 inline-flex h-12 min-h-12 items-center justify-center rounded-ctl bg-primary px-5 text-base font-semibold text-primary-fg shadow-card transition-transform duration-100 hover:brightness-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
          >
            {t.catalog.play}
          </Link>
        </div>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
