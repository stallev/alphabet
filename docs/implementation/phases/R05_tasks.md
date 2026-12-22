# R05 · События и портал

[Описание](R05_phase_description.md) · [PRD](../../games/timeline/prd.md) · [ADR-008](../../architecture/ADR-008-timeline.md) · [матрица H/N/S](../specs/timeline_acceptance.md) · [оркестратор](../../prompts/timeline-start.md). Обязательные инструкции для каждого CU — [исполнитель](../../prompts/timeline-implementer.md) и [независимый reviewer](../../prompts/timeline-reviewer.md). Начало после базовая документация в HEAD. Выполнять задачи сверху вниз. Каждая зависит от предыдущей, первая в CU2 требует коммит CU1. Files задаёт допустимые пути плюс этот файл. Для каждого пункта проверить его Acceptance и соответствующую часть H/N/S, весь набор строки обязателен на границе CU. Браузерные артефакты только в .local.

### R05-CU1 — feat(timeline): add versioned event catalog and import · Review: reviewer · Smoke: none · Commit: auto

Миграция и безопасный импорт. Smoke none отключает только отдельную остановку драйвера. Все строки UI обязательны для обоих агентов.

- [x] R05-T1 · T3 · Создать модели и ограничения · PRD: [D §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.1](../contracts/timeline_data.md) · Spec: [data §1.3](../specs/timeline_data.md)
      Files: `prisma/schema.prisma`, `prisma/migrations/20261222000100_timeline_catalog/migration.sql`, `docs/architecture/database_schema.md`
      Acceptance: Миграция добавляет пять таблиц и частичный индекс. Проверить SQL, FK, генерацию клиента, прежняя схема и история миграций сохранены.
      Paths: H [D-H] · N [D-N] · S [D-S]
      Tests: [D §1.1](../specs/timeline_acceptance.md)

- [x] R05-T2 · T3 · Описать адаптеры источников и общий тип · PRD: [D §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.2](../contracts/timeline_data.md) · Spec: [data §1.1](../specs/timeline_data.md)
      Files: `games/timeline/validators/source{,.test}.ts`, `games/timeline/data/normalize{,.test}.ts`
      Acceptance: Два формата → 58 и 112 объектов без потери metadata. Пустая ссылка или дубль останавливает импорт.
      Paths: H [D-H] · N [D-N] · S [D-S]
      Tests: [D §1.1](../specs/timeline_acceptance.md)

- [x] R05-T3 · T3 · Кодировать поправки и группы · PRD: [D §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.1](../contracts/timeline_data.md) · Spec: [data §1.2](../specs/timeline_data.md)
      Files: `games/timeline/data/chronology{,.test}.ts`, `games/timeline/data/ordered-ids.ts`
      Acceptance: Сохранить массивы externalId в игровом порядке по slug и тест равенства нормализации, без метаданных. Проверить ранги 18,23,24,19 и все членства, J2 и J4 пересекаются только на 13.
      Paths: H [D-H] · N [D-N] · S [D-S]
      Tests: [D §1.1](../specs/timeline_acceptance.md)

- [x] R05-T4 · T3 · Собрать CLI предварительной проверки · PRD: [D §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.2](../contracts/timeline_data.md) · Spec: [data §1.3](../specs/timeline_data.md)
      Files: `prisma/import-timeline.ts`, `games/timeline/data/prepare-import{,.test}.ts`
      Acceptance: dry-run печатает счётчики и checksum без подключения к БД. Посторонний флаг отклоняется.
      Paths: H [D-H] · N [D-N] · S [D-S]
      Tests: [D §1.1](../specs/timeline_acceptance.md)

- [x] R05-T5 · T3 · Записать обе коллекции атомарно · PRD: [D §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.2](../contracts/timeline_data.md) · Spec: [data §1.3](../specs/timeline_data.md)
      Files: `games/timeline/server/import-catalog{,.test}.ts`, `prisma/import-timeline.ts`
      Acceptance: Реализовать также --apply-production по [§1.5](../specs/timeline_data.md). На тестовом стенде повтор даёт 0 новых строк, конфликт и сбой второго набора откатывают запись. Защиту рабочего режима проверить без рабочих записей. Саму миграцию и публикацию на рабочей БД выполняет оркестратор после коммита.
      Paths: H [D-H] · N [D-N] · S [D-S]
      Tests: [D §1.1](../specs/timeline_acceptance.md)

- [x] R05-T6 · T3 · Закрепить интеграционную проверку и откат · PRD: [D §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.2](../contracts/timeline_data.md) · Spec: [data §1.3](../specs/timeline_data.md)
      Files: `games/timeline/server/import-catalog.integration.test.ts`, `docs/architecture/database_schema.md`
      Acceptance: Обычный test не открывает соединение. Обязательный отдельный прогон D по §1.3 на тестовой БД подтверждает 170 событий, ссылки, группы, защиту публикации и неизменность Alphabet. Записать порядок восстановления.
      Paths: H [D-H] · N [D-N] · S [D-S]
      Tests: [D §1.1](../specs/timeline_acceptance.md)

### R05-CU2 — feat(timeline): register game and expose published datasets · Review: reviewer · Smoke: none · Commit: auto

Каталог и маршрут. Smoke none отключает только отдельную остановку драйвера. Все строки UI обязательны для обоих агентов.

- [x] R05-T7 · T3 · Валидировать запросы и проекцию DTO · PRD: [P §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.3](../contracts/timeline_data.md) · Spec: [data §1.4](../specs/timeline_data.md)
      Files: `games/timeline/validators/catalog{,.test}.ts`
      Acceptance: Лишние поля и неверная версия отклонены, DTO не содержит исходный JSON.
      Paths: H [P-H] · N [P-N] · S [P-S]
      Tests: [P §1.1](../specs/timeline_acceptance.md)

- [x] R05-T8 · T3 · Реализовать серверное чтение с фильтром публикации · PRD: [P §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.3](../contracts/timeline_data.md) · Spec: [data §1.4](../specs/timeline_data.md)
      Files: `games/timeline/server/catalog.server.ts`, `games/timeline/server/catalog.test.ts`
      Acceptance: Список и деталь исключают черновики, локаль выбирается для набора целиком, ошибки преобразованы в коды.
      Paths: H [P-H] · N [P-N] · S [P-S]
      Tests: [P §1.1](../specs/timeline_acceptance.md)

- [x] R05-T9 · T3 · Подключить два публичных Server Actions · PRD: [P §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.3](../contracts/timeline_data.md) · Spec: [data §1.4](../specs/timeline_data.md)
      Files: `games/timeline/server/actions/list-datasets.ts`, `games/timeline/server/actions/get-dataset.ts`, `games/timeline/server/actions/catalog.test.ts`
      Acceptance: Гость получает разрешённый срез, запрос снятой версии даёт NOT_AVAILABLE, обработка исключений не раскрывает детали.
      Paths: H [P-H] · N [P-N] · S [P-S]
      Tests: [P §1.1](../specs/timeline_acceptance.md)

- [x] R05-T10 · T1 · Добавить manifest, страницу и регистрацию · PRD: [P §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.3](../contracts/timeline_data.md) · Spec: [data §1.4](../specs/timeline_data.md)
      Files: `games/timeline/manifest.ts`, `games/timeline/manifest-data.ts`, `games/timeline/page.tsx`, `games/registry.ts`, `games/registry.test.ts`, `app/[game]/page.test.ts`
      Acceptance: Ожидания slug обновлены в обоих тестах, / и /timeline открываются, /alphabet и неизвестный slug без регрессии.
      Paths: H [P-H] · N [P-N] · S [P-S]
      Tests: [P §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · каталог, маршрут и возврат

- [x] R05-T11 · T1 · Показать выбор набора в оболочке · PRD: [P §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [data §1.3](../contracts/timeline_data.md) · Spec: [data §1.4](../specs/timeline_data.md)
      Files: `games/timeline/TimelineClient.tsx`, `games/timeline/components/DatasetPicker.tsx`, `games/timeline/i18n/{ru,en}.ts`, `games/timeline/page.tsx`
      Acceptance: Список, число событий, EN fallback, пустое состояние и повтор чтения доступны гостю, тексты только из словарей.
      Paths: H [P-H] · N [P-N] · S [P-S]
      Tests: [P §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · выбор, пусто, ошибка и повтор
