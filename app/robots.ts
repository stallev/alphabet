import type { MetadataRoute } from "next";

import { SITE } from "@/shared/config/site";
import { buildRobots } from "@/shared/seo/build-robots";

export default function robots(): MetadataRoute.Robots {
  return buildRobots({ indexable: SITE.indexable, siteUrl: SITE.url });
}
