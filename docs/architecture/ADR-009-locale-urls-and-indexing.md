# ADR-009 — Локали в URL, hreflang и открытие индексации

**Тип:** ADR  
**Статус:** Accepted  
**Версия:** 1.0  
**Дата:** 2026-12-24  
**Зависит от:** ADR-006 (i18n, cookie-based locale), ADR-007 (SEO), [`i18n_contract.md`](../implementation/contracts/i18n_contract.md) §1.4  
**Затрагивает:** `app/[locale]/*`, `shared/i18n/*`, `shared/seo/*`, `app/robots.ts`, `app/sitemap.ts`, `shared/config/site.ts`, `proxy.ts`, `next.config.ts`

---

## Context

После R03 сайт использовал один URL для RU и EN: локаль хранилась в cookie `locale`, а `SITE.indexable` был `false` (ADR-006, ADR-007). Это упрощало MVP, но блокирует нормальную индексацию обеих языковых версий: поисковый краулер получает один URL и одну версию контента (зависит от `Accept-Language`/дефолта), hreflang нельзя объявить корректно.

Для запуска индексации главной и игровых страниц нужно, чтобы каждая языковая версия имела стабильный канонический URL.

## Decision

1. **Канонические публичные URL локализованы префиксом**: `/ru/...` и `/en/...`.
2. **`/` — неканоническая точка входа.** Корень редиректит на `/ru` или `/en` по cookie `locale`, затем по `Accept-Language`, иначе на `DEFAULT_LOCALE` (`ru`). Для поисковиков в sitemap/alternates объявляется `x-default = /`.
3. **Старые публичные пути без префикса** (`/alphabet`, `/timeline`, `/game`) получают постоянный redirect на локализованный путь, чтобы сохранить внешние ссылки.
4. **`hreflang` обязателен** для локализованных публичных страниц: `ru`, `en`, `x-default`. Canonical указывает на текущую локаль.
5. **`LocaleSwitcher` меняет URL**, а не только cookie. Cookie сохраняется как предпочтение пользователя.
6. **Служебные разделы остаются без локали**: `/admin/*`, `/api/*`, `/dev/*`, статические файлы. Они закрыты от индексации.
7. **`SITE.indexable = true`** для прод-домена `NEXT_PUBLIC_SITE_URL`. `robots.txt` разрешает публичные страницы и закрывает служебные; sitemap содержит только канонические локализованные URL активных игр.
8. **Правила игр получают отдельные индексируемые страницы**: `/{locale}/{game}/rules` (RU/EN), чтобы поисковик и пользователь видели полный текст правил.

## Rejected alternatives

| Альтернатива | Почему отклонена |
|--------------|------------------|
| Оставить один URL + cookie | Нельзя корректно объявить hreflang; одна версия конкурирует с другой; индексация второй локали непредсказуема |
| Домен/поддомен на язык | Избыточно для двух локалей и текущего размера продукта |
| Динамическая выдача по `Accept-Language` на одном URL | Плохой канонический сигнал для поисковиков, сложнее кэширование и отладка |
| Открыть индексацию без hreflang | Быстро, но оставляет SEO-долг и смешивает языковые сигналы |

## Consequences

### Positive

- У RU и EN есть собственные канонические URL.
- Sitemap/metadata могут объявить hreflang и x-default.
- Главная и страницы правил игр индексируются как обычные HTML-страницы.

### Negative

- Все внутренние ссылки должны учитывать locale.
- Нужны redirects со старых URL.
- Документы/контракты i18n и routing требуют синхронизации.

### Security / SEO

- Индексируются только публичные локализованные страницы.
- `/admin`, `/api`, `/dev` остаются `noindex` и запрещены в robots.
- Canonical/OG URL должны строиться от `NEXT_PUBLIC_SITE_URL` прод-домена.

## Implementation notes

- `shared/config/site.ts`: `indexable: true`.
- `shared/seo/build-metadata.ts`: поддержка `alternates.languages`.
- `app/sitemap.ts`: локализованные URL + alternates.
- `app/[locale]/...`: локализованные home/game/rules.
- `app/page.tsx`, `app/[game]/page.tsx`: redirects со старых URL.

## Compliance checklist

- [ ] `/` редиректит на `/ru` или `/en`.
- [ ] `/ru` и `/en` отдают `200`, корректный `lang`, canonical и hreflang.
- [ ] `/ru/alphabet/rules` и `/en/timeline/rules` индексируемы.
- [ ] `/robots.txt` разрешает публичные страницы и содержит sitemap.
- [ ] `/sitemap.xml` содержит локализованные URL активных игр и правил.
- [ ] `/admin` и `/dev` остаются `noindex`.
