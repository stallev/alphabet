import type { MetadataRoute } from "next";

import { listGames } from "@/games/registry";
import { SITE } from "@/shared/config/site";
import { buildSitemap } from "@/shared/seo/build-sitemap";

export default function sitemap(): MetadataRoute.Sitemap {
  const gamePaths = listGames()
    .filter((game) => game.status === "active")
    .map((game) => `/${game.slug}`);

  return buildSitemap({
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    paths: ["/", ...gamePaths],
  });
}
