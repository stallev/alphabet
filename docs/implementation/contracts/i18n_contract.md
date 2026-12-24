# Контракт интернационализации (RU/EN)

**Тип:** Contract  
**Статус:** Draft  
**Версия:** 1.2  
**Дата:** 2026-12-24 (ADR-009: локали в URL, открытие индексации)  
**Зависит от:** решение D6, ADR-009; текущий подход — [`i18n-approach.md`](../../architecture/i18n-approach.md)  
**Используется в:** R02-CU3 (типы и каркас), R03-CU2…CU8, SEO/индексация

---

## §1 Принципы

1. Активные локали: **`ru`** (по умолчанию) и **`en`**. Локали `uk`, `de`, `ro`, которые есть в текущем коде Alphabet, остаются в данных, но **выключены**: не показываются в переключателе и не принимаются в URL.
2. Публичные канонические URL содержат префикс локали: `/ru/...`, `/en/...` (ADR-009). Локаль маршрута — источник истины для рендера и метаданных.
3. `/` редиректит на `/ru` или `/en` по cookie `locale`, затем по `Accept-Language`, иначе на `DEFAULT_LOCALE` (`ru`). Cookie `locale` (`ru` | `en`, `Path=/`, `SameSite=Lax`, срок 1 год) хранит предпочтение пользователя.
4. В коде нет строк интерфейса вне словарей.
5. Для публичных локализованных страниц объявляются `canonical`, `hreflang` (`ru`, `en`) и `x-default` (ADR-009). Служебные разделы (`/admin`, `/api`, `/dev`) вне локалей и не индексируются.

## §2 Словари

| Пространство | Путь | Содержимое |
|--------------|------|------------|
| Портал + game-kit | `shared/i18n/dictionaries/{ru,en}.ts` | `site`, `nav`, `catalog`, `gameKit.*` (кнопки kit, подписи диалогов), `errors` |
| Игра | `games/<slug>/i18n/{ru,en}.ts` | все тексты игры |

- `ru.ts` — эталон: `export const ru = { … } as const`; `en.ts` обязан иметь **тот же набор ключей**: `export const en: Dictionary = { … }` где `type Dictionary = DeepStringRecord<typeof ru>` (`DeepStringRecord` заменяет литералы значений на `string`).
- Плейсхолдеры в строках — `{name}`; подстановка — функция `format(template, values)` из `shared/i18n/format.ts` (с тестом).
- Ключи: `camelCase`, вложенность ≤ 3 уровней.
- Множественное число: через `Intl.PluralRules(locale)` и ключи вида `teams: { one: '…', few: '…', many: '…', other: '…' }` — функция `plural(locale, forms, n)` в `shared/i18n/plural.ts` (с тестом, включая русские формы 1/2/5/11/21).

## §3 API (`shared/i18n`)

```ts
export const ACTIVE_LOCALES = ['ru', 'en'] as const;
export const DEFAULT_LOCALE: Locale = 'ru';
export const LOCALE_COOKIE = 'locale';

// server
export async function getLocale(): Promise<Locale>;               // cookie → Accept-Language → DEFAULT_LOCALE
export async function getDictionary(): Promise<Dictionary>;       // портал + kit на текущей локали

// client
export function I18nProvider(props: { locale: Locale; dictionary: Dictionary; children: ReactNode }): ReactNode;
export function useLocale(): Locale;
export function useT(): Dictionary;                                // словарь портала + kit

// игра
export function GameI18nProvider<T>(props: { value: T; children: ReactNode }): ReactNode;
export function useGameT<T>(): T;                                  // словарь игры; типизируется в games/<slug>/i18n/use-game-t.ts

// переключение
export async function setLocale(locale: Locale): Promise<void>;    // Server Action: валидирует по ACTIVE_LOCALES, ставит cookie, revalidatePath('/', 'layout')
export function LocaleSwitcher(): ReactNode;                       // RU | EN, кнопки-переключатель
```

- `app/layout.tsx` читает `getLocale()` → `<html lang={locale}>` и оборачивает приложение в `I18nProvider`.
- `games/<slug>/page.tsx` загружает словарь игры для `locale` и оборачивает контент в `GameI18nProvider`.
- Клиентский переключатель вызывает `setLocale` (Server Action) через `useTransition`; страница перерисовывается без полной перезагрузки.
- Состояние «локаль в Zustand + localStorage» удаляется (R03-CU5).

## §4 Данные игры и локаль

Языковая принадлежность данных игры (например, наборы вопросов с `language`) — забота игры: она получает `locale` из props и фильтрует свои данные. Если данных на выбранной локали нет — показывает данные локали `ru` и сообщение из словаря.

## §5 Критерии соответствия

- [ ] `en.ts` и `ru.ts` проходят проверку типов (пропущенный ключ — ошибка `typecheck`)
- [ ] Нет кириллицы в строках интерфейса вне словарей и данных — для **охваченных путей**: `shared/**`, `app/page.tsx`, `app/_components/**`, `app/[game]/**`, `games/_template/**`, файлы игрового экрана Alphabet (`GameApp`, `Card`, `*Container`, `logic/`, `page.tsx`). Проверка: `rg "[А-Яа-яЁё]" <пути> --glob '!**/i18n/**' --glob '!**/*.test.*' --glob '!data/**'` (русские комментарии допустимы)
- [ ] **Унаследованные пути (не охвачены R03, переходят в R04):** `app/admin/**`, `app/api/**`, `games/alphabet/components/{AIGenerator,QuestionEditor,QuestionLibrary,QuestionLibraryPage,PromptPage,OperatorGuide,CreditsGateOverlay}.tsx`, `games/alphabet/{validators,server,lib/audio.ts,constants.ts,manifest.ts}`; список зафиксирован в `R03_tasks.md` (аудит), новые файлы в него не добавляются
- [ ] Переключение RU↔EN меняет `<html lang>`, тексты портала и Alphabet; cookie `locale` выставлена
- [ ] Недопустимое значение cookie (`de`) игнорируется → `DEFAULT_LOCALE`
