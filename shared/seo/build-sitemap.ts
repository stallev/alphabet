import type { MetadataRoute } from "next";

export interface BuildSitemapInput {
  indexable: boolean;
  siteUrl: string;
  /** Канонические пути публичных страниц, например "/" и "/alphabet". */
  paths: readonly string[];
}

/**
 * Собирает sitemap из флага индексации и списка публичных путей.
 *
 * Пока сайт закрыт, карта пуста: отправлять в поисковики страницы с
 * `noindex` бессмысленно. После открытия индексации в неё попадают только
 * переданные публичные пути (без admin/dev и coming-soon).
 */
export function buildSitemap({
  indexable,
  siteUrl,
  paths,
}: BuildSitemapInput): MetadataRoute.Sitemap {
  if (!indexable) {
    return [];
  }

  return paths.map((path) => ({
    url: new URL(path, siteUrl).href,
  }));
}
