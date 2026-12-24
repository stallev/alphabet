import type { MetadataRoute } from "next";

export interface BuildSitemapInput {
  indexable: boolean;
  siteUrl: string;
  gameSlugs: readonly string[];
}

/**
 * Собирает sitemap из флага индексации и списка игр.
 *
 * Пока сайт закрыт, карта пуста. После открытия индексации в неё попадают
 * локализованные публичные URL: главные, игры и страницы правил.
 */
export function buildSitemap({
  indexable,
  siteUrl,
  gameSlugs,
}: BuildSitemapInput): MetadataRoute.Sitemap {
  if (!indexable) {
    return [];
  }

  const abs = (path: string) => new URL(path, siteUrl).href;
  const entries: MetadataRoute.Sitemap = [];

  entries.push({
    url: abs("/ru"),
    alternates: { languages: { ru: abs("/ru"), en: abs("/en"), "x-default": abs("/ru") } },
  });
  entries.push({
    url: abs("/en"),
    alternates: { languages: { ru: abs("/ru"), en: abs("/en"), "x-default": abs("/ru") } },
  });

  for (const slug of gameSlugs) {
    entries.push({
      url: abs(`/ru/${slug}`),
      alternates: {
        languages: {
          ru: abs(`/ru/${slug}`),
          en: abs(`/en/${slug}`),
          "x-default": abs(`/ru/${slug}`),
        },
      },
    });
    entries.push({
      url: abs(`/en/${slug}`),
      alternates: {
        languages: {
          ru: abs(`/ru/${slug}`),
          en: abs(`/en/${slug}`),
          "x-default": abs(`/ru/${slug}`),
        },
      },
    });
    entries.push({
      url: abs(`/ru/${slug}/rules`),
      alternates: {
        languages: {
          ru: abs(`/ru/${slug}/rules`),
          en: abs(`/en/${slug}/rules`),
          "x-default": abs(`/ru/${slug}/rules`),
        },
      },
    });
    entries.push({
      url: abs(`/en/${slug}/rules`),
      alternates: {
        languages: {
          ru: abs(`/ru/${slug}/rules`),
          en: abs(`/en/${slug}/rules`),
          "x-default": abs(`/ru/${slug}/rules`),
        },
      },
    });
  }

  return entries;
}
