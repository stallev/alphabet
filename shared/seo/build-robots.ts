import type { MetadataRoute } from "next";

/** Разделы, которые не индексируются, даже когда сайт открыт для поиска. */
export const NON_INDEXABLE_PATHS = ["/admin", "/dev", "/api"] as const;

export interface BuildRobotsInput {
  indexable: boolean;
  siteUrl: string;
}

/**
 * Собирает `robots.txt` из флага индексации.
 *
 * Пока `SITE.indexable === false`, весь сайт закрыт: это защищает превью и
 * локальные стенды. После открытия индексации публичные страницы доступны,
 * служебные разделы закрыты, а sitemap объявляется явно.
 */
export function buildRobots({
  indexable,
  siteUrl,
}: BuildRobotsInput): MetadataRoute.Robots {
  if (!indexable) {
    return {
      rules: { userAgent: "*", disallow: "/" },
    };
  }

  const origin = new URL(siteUrl).origin;

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [...NON_INDEXABLE_PATHS],
    },
    sitemap: new URL("/sitemap.xml", origin).href,
    host: origin,
  };
}
