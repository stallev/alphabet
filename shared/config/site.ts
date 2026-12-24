/**
 * Глобальная конфигурация сайта — источник истины для SEO и брендинга.
 *
 * `url` — публичный URL прод-окружения (для `metadataBase`, OG/Twitter absolute URLs).
 * `indexable` — разрешает индексацию публичных страниц и наполнение sitemap.
 * Локали обслуживаются по URL `/ru/...` и `/en/...` (ADR-009).
 */
export const SITE = {
  name: "Circle",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  indexable: true,
  ogImage: "/opengraph-image.png",
  twitter: process.env.NEXT_PUBLIC_TWITTER_HANDLE,
} as const;
