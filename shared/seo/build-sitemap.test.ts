import { describe, expect, it } from "vitest";

import { buildSitemap } from "./build-sitemap";

const SITE_URL = "https://circle.example";

describe("buildSitemap", () => {
  it("stays empty while the site is not indexable", () => {
    expect(
      buildSitemap({ indexable: false, siteUrl: SITE_URL, paths: ["/", "/alphabet"] }),
    ).toEqual([]);
  });

  it("lists public paths as absolute URLs once indexable", () => {
    expect(
      buildSitemap({ indexable: true, siteUrl: SITE_URL, paths: ["/", "/alphabet"] }),
    ).toEqual([
      { url: "https://circle.example/" },
      { url: "https://circle.example/alphabet" },
    ]);
  });

  it("returns an empty list when there are no public paths", () => {
    expect(
      buildSitemap({ indexable: true, siteUrl: SITE_URL, paths: [] }),
    ).toEqual([]);
  });
});
