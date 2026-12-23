import { describe, expect, it } from "vitest";

import { buildRobots, NON_INDEXABLE_PATHS } from "./build-robots";

const SITE_URL = "https://circle.example";

describe("buildRobots", () => {
  it("closes the whole site while it is not indexable", () => {
    const robots = buildRobots({ indexable: false, siteUrl: SITE_URL });

    expect(robots).toEqual({
      rules: { userAgent: "*", disallow: "/" },
    });
  });

  it("opens public pages and hides service sections once indexable", () => {
    const robots = buildRobots({ indexable: true, siteUrl: SITE_URL });

    expect(robots).toEqual({
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: [...NON_INDEXABLE_PATHS],
      },
      sitemap: "https://circle.example/sitemap.xml",
      host: "https://circle.example",
    });
  });

  it("normalizes a site URL with a trailing path to its origin", () => {
    const robots = buildRobots({
      indexable: true,
      siteUrl: "https://circle.example/base",
    });

    expect(robots.sitemap).toBe("https://circle.example/sitemap.xml");
    expect(robots.host).toBe("https://circle.example");
  });
});
