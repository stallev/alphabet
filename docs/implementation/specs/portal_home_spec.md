# Спецификация главной страницы портала (каталог)

**Тип:** Spec  
**Статус:** Draft  
**Версия:** 1.2  
**Дата:** 2026-12-23  
**Зависит от:** [`game_manifest_contract.md`](../contracts/game_manifest_contract.md), [`design_tokens_contract.md`](../contracts/design_tokens_contract.md), [`i18n_contract.md`](../contracts/i18n_contract.md)  
**Используется в:** R03-CU7; обновление SEO-фундамента и контентных секций главной

---

## §1 Структура страницы `/`

| Блок | Содержание |
|------|-----------|
| Шапка (`SiteHeader`) | Логотип (знак «C» в круге `accent`) и имя `SITE.name` (**Circle**) (ссылка на `/`), `LocaleSwitcher`. Прилипает к верху (`sticky`), высота 56 px; `backdrop-filter` допустим только здесь |
| Hero | `h1` — слоган портала; подзаголовок `home.heroLead` в одну-две строки; CTA-ссылка `home.heroCta` на якорь `#games`. Без картинок, размытых пятен и градиентов; текст конкретный, без описания дизайна |
| Каталог (`#games`) | Видимый `h2` `catalog.title`, вводная строка `home.catalogIntro` и сетка `GameCard` (§2) из `listGames()` |
| «Как играть» (`#how-to-play`) | `h2` `home.howTitle`, `home.howLead` и упорядоченный список из трёх шагов (`ol` → `h3` + текст) |
| «Что такое Circle» (`#about`) | `h2` `home.aboutTitle`, абзац `home.aboutBody`, `h3` `home.audienceTitle` и список аудитории |
| FAQ (`#faq`) | `h2` `home.faqTitle` и пять раскрывающихся вопросов на нативных `details`/`summary` |
| Подвал (`SiteFooter`) | Навигация по якорям страницы (`nav.sections`) и © год, имя портала. Ссылки «О проекте»/«Конфиденциальность» — только когда страницы появятся |

Порядок заголовков: один `h1`, затем `h2` секций и `h3` внутри секций и карточек. Админская ссылка в шапке не показывается.

Перед шапкой стоит skip-link `nav.skipToContent` на `#main`.

## §2 `GameCard`

Файл: `app/_components/GameCard.tsx` (специфичен для портала, не для игры).

| Элемент | Правило |
|---------|---------|
| Плитка | Блок 16:10 цвета `game-<tone>` с глифом `manifest.tile.glyph` (крупно, контраст ≥ 7:1 с `game-<tone>-fg`), без изображений и градиентов; `aria-hidden` (название — в `h3`) |
| Название | `manifest.title[locale]`, `h3` (внутри `h2` каталога), максимум 2 строки |
| Слоган | `manifest.tagline[locale]`, максимум 2 строки |
| Теги | До 3 `Badge` с переводом тега из `catalog.tags.*` |
| Мета | Команды `{min}–{max}`, длительность (если есть), возраст «{minAge}+» (если есть) — компактной строкой с иконками `lucide-react` |
| Действие | `active`: кнопка «Играть» — вся карточка кликабельна (`<Link href="/{slug}">`, один фокусируемый элемент). `coming-soon`: бейдж «Скоро», карточка не ссылка (`aria-disabled`), приглушена |
| Состояния | default, hover (усиление `shadow-card`, без `scale`), focus-visible (кольцо `focus`), `coming-soon` |

Текст карточки не меньше 14 px: теги и мета используют `text-sm` через `className` поверх `Badge`.

## §3 Адаптивность

| Ширина | Колонки | Отступы |
|--------|:------:|--------|
| 360 px | 1 | 16 px |
| 768 px | 2 | 24 px |
| 1280 px | 3 | 32 px, контейнер максимум 1120 px |

Без горизонтальной прокрутки; цели касания ≥ 44 px (контролы 48 px).

## §4 Пустые и крайние случаи

| Случай | Поведение |
|--------|-----------|
| В реестре нет игр | Сообщение `catalog.empty` и подсказка; без ошибок |
| Одна игра | Сетка не растягивает карточку на всю ширину (макс. ширина колонки) |
| Длинное название/слоган | Усечение по строкам (`line-clamp`) |
| `coming-soon` | Плитка приглушена (контраст названия ≥ 4.5:1), глиф сохраняется |
| Много игр (≥ 12) | Сетка без пагинации; фильтры — вне объёма |

## §5 Метаданные и SEO

- `generateMetadata` главной: `title` = `` `${SITE.name} — ${site.tagline}` ``, `description` = `site.description` (140–160 символов), `canonical` = `/`, `og:*`/`twitter:*` через `buildMetadata`.
- Canonical задаётся **постранично**, не в корневом layout: служебные страницы не наследуют canonical главной.
- `robots` берётся из `SITE.indexable`. Пока флаг `false`, весь сайт закрыт; admin/dev закрыты явно всегда.
- `app/robots.ts`: при закрытом сайте `Disallow: /`; после открытия разрешает публичные страницы, закрывает `/admin`, `/dev`, `/api` и объявляет sitemap.
- `app/sitemap.ts`: пока сайт закрыт — пустая карта; после открытия — `/` и активные игры из реестра (без `coming-soon`).
- Структурированные данные на `/`: JSON-LD `WebSite`, `Organization` и `ItemList` активных игр. FAQ дополнительно размечается как `FAQPage` из тех же видимых вопросов.
- Иконки: `app/icon.svg` (знак «C»), `app/apple-icon.tsx`, `app/manifest.ts`.
- Один `h1` на странице; порядок заголовков не пропускает уровни.
- hreflang не добавляется: оба языка живут на одном URL (cookie-based i18n, `i18n_contract.md` §1.4). Открытие индексации требует отдельного ADR.

## §6 Тексты (ключи словаря `shared/i18n`)

`site.name`, `site.tagline`, `site.description`, `nav.home`, `nav.catalog`, `nav.skipToContent`, `nav.sections`, `catalog.*`, `home.*`:

- Hero и каталог: `home.heroLead`, `home.heroCta`, `home.catalogIntro`.
- «Как играть»: `home.howTitle`, `home.howLead`, `home.stepChooseTitle/Body`, `home.stepGatherTitle/Body`, `home.stepPlayTitle/Body`.
- «Что такое Circle»: `home.aboutTitle`, `home.aboutBody`, `home.audienceTitle`, `home.audienceYouth/Camp/School/Family`.
- FAQ: `home.faqTitle`, `home.faqInstallQuestion/Answer`, `home.faqTeamsQuestion/Answer`, `home.faqScreenQuestion/Answer`, `home.faqLanguagesQuestion/Answer`, `home.faqAccountQuestion/Answer`.

Словари RU/EN обязаны совпадать по набору ключей (`i18n_contract.md` §2).

## §7 Критерии приёмки

- [ ] Карточки Alphabet и Timeline ведут на `/alphabet` и `/timeline`
- [ ] Временная запись `coming-soon` (локально, не коммитится) отображается как «Скоро» и не кликабельна
- [ ] Пустой реестр показывает `catalog.empty`
- [ ] Ширины 360/768/1280: колонки по §3, нет горизонтальной прокрутки
- [ ] Навигация клавиатурой: skip-link, Tab по карточкам, переключателю языка и FAQ, фокус виден
- [ ] RU/EN переключаются без перезагрузки URL; словари совпадают по ключам
- [ ] `/robots.txt` закрывает сайт при `SITE.indexable === false`; `/sitemap.xml` пуст
- [ ] При `SITE.indexable === true` (проверка тестом хелперов) robots разрешает публичное, sitemap содержит `/` и активные игры
- [ ] JSON-LD на `/` валиден (Rich Results Test) и совпадает с видимым контентом
- [ ] Один `h1`; карточки игр и шаги используют `h3`
