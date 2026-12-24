import { describe, expect, it } from "vitest";

import { buildSitemap } from "./build-sitemap";

const SITE_URL = "https://circle.example";

describe("buildSitemap", () => {
  it("stays empty while the site is not indexable", () => {
    expect(
      buildSitemap({ indexable: false, siteUrl: SITE_URL, gameSlugs: ["alphabet"] }),
    ).toEqual([]);
  });

  it("lists localized home, game and rules URLs with alternates", () => {
    const entries = buildSitemap({ indexable: true, siteUrl: SITE_URL, gameSlugs: ["alphabet"] });

    expect(entries).toEqual([
      {
        url: "https://circle.example/ru",
        alternates: {
          languages: {
            ru: "https://circle.example/ru",
            en: "https://circle.example/en",
            "x-default": "https://circle.example/ru",
          },
        },
      },
      {
        url: "https://circle.example/en",
        alternates: {
          languages: {
            ru: "https://circle.example/ru",
            en: "https://circle.example/en",
            "x-default": "https://circle.example/ru",
          },
        },
      },
      {
        url: "https://circle.example/ru/alphabet",
        alternates: {
          languages: {
            ru: "https://circle.example/ru/alphabet",
            en: "https://circle.example/en/alphabet",
            "x-default": "https://circle.example/ru/alphabet",
          },
        },
      },
      {
        url: "https://circle.example/en/alphabet",
        alternates: {
          languages: {
            ru: "https://circle.example/ru/alphabet",
            en: "https://circle.example/en/alphabet",
            "x-default": "https://circle.example/ru/alphabet",
          },
        },
      },
      {
        url: "https://circle.example/ru/alphabet/rules",
        alternates: {
          languages: {
            ru: "https://circle.example/ru/alphabet/rules",
            en: "https://circle.example/en/alphabet/rules",
            "x-default": "https://circle.example/ru/alphabet/rules",
          },
        },
      },
      {
        url: "https://circle.example/en/alphabet/rules",
        alternates: {
          languages: {
            ru: "https://circle.example/ru/alphabet/rules",
            en: "https://circle.example/en/alphabet/rules",
            "x-default": "https://circle.example/ru/alphabet/rules",
          },
        },
      },
    ]);
  });
});
