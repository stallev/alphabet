# Схема базы данных (канон)

> Проект R05: пять моделей Timeline объявлены в [`prisma/schema.prisma`](../../prisma/schema.prisma), миграция `20261222000100_timeline_catalog` применяется к рабочей БД оркестратором после R05-CU1. [Контракт и ограничения](../implementation/contracts/timeline_data.md).

**Тип:** Architecture  
**Статус:** Canonical  
**Версия:** 1.0  
**Дата:** 2026-10-23  
**Источник:** [`prisma/schema.prisma`](../../prisma/schema.prisma)  
**Зависит от:** ADR-001, ADR-003, [`repo_structure_contract.md`](../implementation/contracts/repo_structure_contract.md) §2

---

## Обзор

PostgreSQL 17 (Neon). Prisma Client — singleton [`server/db/client.ts`](../../server/db/client.ts). Имена таблиц и миграции не менялись в R02.

## Перечисления

| Enum (Prisma) | Таблица SQL | Владелец | Значения |
|---------------|-------------|----------|----------|
| `UserRole` | `user_role` | портал | `admin`, `editor`, `subscriber` |
| `SuiteSourceType` | `suite_source_type` | `games/alphabet` | `json`, `manual`, `ai`, `system` |
| `ComplexityLevel` | `complexity_level` | `games/alphabet` | `easy`, `medium`, `hard` |

## Модели

### `User` → `users`

| | |
|---|---|
| **Владелец** | портал |
| **Назначение** | Учётные записи (MVP: роль `admin`) |
| **Чтение** | `server/auth/`, сессия JWT; админка — список при необходимости |
| **Запись** | seed / ручное создание; post-MVP — регистрация |

Поля: `id`, `email`, `password_hash`, `name`, `role`, `created_at`, `updated_at`. Связь: `suites` → `QuestionSuite[]`.

### `QuestionSuite` → `question_suites`

| | |
|---|---|
| **Владелец** | `games/alphabet` |
| **Назначение** | Наборы вопросов (системные и пользовательские) |
| **Чтение** | `games/alphabet/server/`, публичный `GET /api/suites`, админка |
| **Запись** | `games/alphabet/server/actions/` (import, delete), admin JSON import |

Поля: `id`, `title`, `language` (ISO 639-1), `is_system`, `source_type`, `description`, `created_by_id`, timestamps. Индексы: `language`, `is_system`.

### `Question` → `questions`

| | |
|---|---|
| **Владелец** | `games/alphabet` |
| **Назначение** | Вопросы внутри набора |
| **Чтение** | через DAL игры и API наборов |
| **Запись** | вместе с набором (import, AI, ручной редактор) |

Поля: `legacy_id`, `question_content`, `complexity_level`, `answers_list` (JSON), `answer_type` (`ID` / `String`), `right_answer_id`, `right_answer_string`, `sort_order`, `suite_id`. Индекс: `suite_id`. `onDelete: Cascade` от набора.

### Timeline catalog → `timeline_*`

Владелец — `games/timeline`. Версионированный каталог событий, отдельный от Question/QuestionSuite; внешних ключей к Alphabet нет. Применяется миграцией `prisma/migrations/20261222000100_timeline_catalog` (SQL в git не хранится по `.gitignore`, файл лежит в рабочем дереве).

| Модель | Таблица | Ключ | Назначение |
|---|---|---|---|
| `TimelineDataset` | `timeline_datasets` | PK `(slug, version)` | Версия набора `jesus`/`acts`: `published`, `checksum`, `metadata` (исходный документ) |
| `TimelineEvent` | `timeline_events` | PK `(slug, version, external_id)` | Событие: `source_order`, `chronology_order`, `period_id`, `date_from`, `date_to`, `certainty`, `metadata` (исходный объект целиком) |
| `TimelineEventTranslation` | `timeline_event_translations` | PK `(slug, version, external_id, locale)` | `title`, `summary`; в v1 только `ru` |
| `TimelineEventReference` | `timeline_event_references` | PK `(slug, version, external_id, position)` | Ссылка на Писание: `book`, `chapter`, `verses`, `position` от 0 |
| `TimelineChronologyRule` | `timeline_chronology_rules` | PK `(slug, version, group_id, external_id)` | Членство события в группе несовместимых; индекс `(slug, version, external_id)` |

Ограничения SQL: частичный UNIQUE `timeline_datasets(slug) WHERE published`; CHECK `version > 0`, `date_from <= date_to`, `source_order > 0`, `chronology_order > 0`, `position >= 0`, `chapter > 0`, `locale IN ('ru','en')`; FK Event→Dataset по `(slug, version)` и три дочерних→Event по `(slug, version, external_id)`, везде `ON DELETE RESTRICT ON UPDATE RESTRICT`.

Чтение — публичный DAL `games/timeline/server`; запись — только локальная CLI `prisma/import-timeline.ts` в явно выбранную БД. Версия неизменяема, кроме `published`.

Порядок восстановления: снять публикацию `UPDATE timeline_datasets SET published = false ...` (освобождает частичный UNIQUE), затем удалять дочерние таблицы раньше родительских — `timeline_chronology_rules`, `timeline_event_references`, `timeline_event_translations`, `timeline_events`, `timeline_datasets`. Автоматического восстановления бэкапа нет: набор пересоздаётся повторным импортом из двух исходных JSON после проверки.

## Правила доступа

| Операция | Кто |
|----------|-----|
| Публичное чтение наборов для игры | без auth (Route Handler + Prisma) |
| Import / delete наборов | `role === 'admin'` в action и `proxy.ts` для `/admin/**` |
| Мутации пользователей | post-MVP |

Новые игры с БД добавляют **свои** модели и DAL в `games/<slug>/server/` (ADR-003, контракт §2).

## Критерии соответствия

- [ ] Документ согласован с `prisma/schema.prisma`
- [ ] Владельцы `QuestionSuite` / `Question` — только Alphabet
