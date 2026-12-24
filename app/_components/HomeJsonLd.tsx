import { SITE } from "@/shared/config/site";
import type { ActiveLocale, GameManifest } from "@/shared/game-kit/manifest";
import { serializeJsonLd } from "@/shared/seo/json-ld";

export interface HomeJsonLdProps {
  locale: ActiveLocale;
  games: readonly GameManifest[];
}

/** Структурированные данные главной: сайт, организация и список игр. */
export function HomeJsonLd({ locale, games }: HomeJsonLdProps) {
  const origin = new URL(SITE.url).origin;
  const activeGames = games.filter((game) => game.status === "active");

  const graph: Record<string, unknown>[] = [
    {
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      name: SITE.name,
      url: `${origin}/${locale}`,
      inLanguage: locale,
    },
    {
      "@type": "Organization",
      "@id": `${origin}/#organization`,
      name: SITE.name,
      url: origin,
    },
  ];

  if (activeGames.length > 0) {
    graph.push({
      "@type": "ItemList",
      "@id": `${origin}/#games`,
      itemListElement: activeGames.map((game, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: game.title[locale],
        url: `${origin}/${locale}/${game.slug}`,
      })),
    });
  }

  const data = { "@context": "https://schema.org", "@graph": graph };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
