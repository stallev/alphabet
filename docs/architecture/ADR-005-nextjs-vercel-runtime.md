# ADR-005 — Политика рантайма Next.js 16 и Vercel

**Тип:** ADR  
**Статус:** Accepted  
**Версия:** 1.1\
**Дата:** 2026-10-23  
**Проверено по:** `next@16.5.3`, `prisma@7.10.1`, `engines.node` — `package.json`, 2026-10-23\
**Зависит от:** ADR-001  
**Затрагивает:** `proxy.ts`, `server/auth/auth.config.ts`, `server/auth/auth.ts`, `next.config.ts`, `package.json`

---

## Context

Circle размещается на **Vercel**. Next.js 16 заменил перехват запросов: канонический файл — **`proxy.ts`** (не `middleware.ts`). Профиль качества **lean** (D8) откладывает Cache Components / Instant Navigations. Версия Prisma закреплена в `package.json` — **7.10.1**.

---

## Decision — версии и хостинг

| Policy | Value |
|--------|-------|
| Next.js | **16.5.3** exact pin (`next`, `eslint-config-next`, `@next/third-parties`) |
| React | 19.x (peer Next 16) |
| Node | `engines`: `^22.12.0 || ^24.0.0` (LTS) |
| Hosting | Vercel |
| ORM | Prisma **7.x** + Neon PostgreSQL v17 |
| Bundler | Turbopack (`next dev --turbopack`, `next build`) |

Bump patch **в рамках текущего minor** Next 16 — в задаче с проверкой `deps:check`. Смена minor (например 16.x → 17) — новый ADR или amend.

---

## Decision — `proxy.ts`

| Item | Policy |
|------|--------|
| Canonical file | Корневой `proxy.ts` |
| Export | `export async function proxy(request: NextRequest)` |
| Imports | Только `server/auth/auth.config.ts` (без Prisma) |
| `server/auth/auth.ts` | **Запрещён** в `proxy.ts` — только Server Actions / Route Handlers |
| Runtime | Node.js (не Edge в proxy) |

---

## Decision — async Request APIs

`cookies()`, `headers()`, `params`, `searchParams` — **await** в Server Components и handlers (Next 15+).

---

## Decision — кэш и навигация

| Item | Policy |
|------|--------|
| `cacheComponents` / `partialPrefetching` | **Не включены** как обязательная политика; вернуться отдельным ADR (D8, lean) |
| Instant Navigations | **Не принято** |
| Инвалидация | `revalidatePath` / `revalidateTag` в Server Actions и handlers |
| Новый `unstable_cache` | Не добавлять; предпочтение — явные теги и DAL |

**Примечание:** в репозитории может временно оставаться `cacheComponents: true` в `next.config.ts` до отдельной задачи; целевая политика MVP — без обязательных Cache Components.

---

## Rejected alternatives

| Альтернатива | Почему отклонена |
|--------------|------------------|
| Next.js 15 + `middleware.ts` | Устаревший перехват; проект уже на 16 |
| Floating `^16` в package.json | Нарушает `deps:check` и предсказуемость CI |
| Обязательный Instant Navigations на R01 | Удорожает каждый CU без текущей продуктовой выгоды |

---

## Consequences

### Positive

- Единый pin стека с CI и Vercel.
- Ясное разделение edge-safe auth config и server auth.

### Negative

- Версии зависимостей проверяются по `package.json`.
- Возможный техдолг `cacheComponents` в config vs политика ADR.

### Security

`proxy.ts` не импортирует секреты БД; admin gate на JWT role.

---

## Критерии соответствия

- [ ] `"next": "16.5.3"` в `package.json`
- [ ] `proxy.ts` существует; `middleware.ts` отсутствует
- [ ] Prisma Client — singleton из `server/db/client.ts`

## Amendment 2026-12-21

Обновлены точные версии Next.js до 16.5.3 и Prisma до 7.10.1. Next.js 16.5 включает декабрьские исправления безопасности. Проверки совместимости выполняются через typecheck, lint, test и production build.
