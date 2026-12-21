# Circle — инструкции для AI-агентов

Circle — портал браузерных командных христианских игр. Первая игра — «Алфавит» (Memory, викторина, наборы вопросов, AI-генерация).

## Как работать

Этот файл — основная точка входа для агентов любого провайдера. Перед изменениями прочитайте инструкции ближайшего каталога и связанные контракты. Вложенные `AGENTS.md` уточняют правила в пределах своего каталога. Учитывайте явные указания пользователя и ограничения среды.

Порядок источников для разработки определён здесь. При конфликте сверяйте их в таком порядке

1. Корневой `AGENTS.md` и применимые вложенные инструкции.
2. ADR в `docs/architecture/`.
3. Контракты в `docs/implementation/contracts/`.
4. PRD, если существуют, затем руководства `docs/guidelines/`, спецификации и примеры.
5. `.cursor/rules/` служат дополнительным справочником и подчиняются этим инструкциям. Примеры и архивы не задают текущую архитектуру.

При расхождении проверьте код, `package.json` и историю решения. Существенный конфликт зафиксируйте и уточните до изменения поведения. Не выдумывайте файлы, API, результаты проверок или возможности среды.

## Архитектура

Next.js 16 App Router, React 19, TypeScript, Prisma 7, Neon PostgreSQL, Auth.js v5, Tailwind 4, Zustand, Framer Motion, Zod. Точные версии берите из `package.json`. Изменения архитектуры и значимых версий оформляйте через ADR.

- `app/` содержит тонкие маршруты, layouts, handlers. Игры загружаются через `games/registry.ts`.
- `games/<slug>/` содержит правила, UI, словари, валидаторы и серверный код игры. Общие примитивы и игровой каркас находятся в `shared/ui/` и `shared/game-kit/`.
- `shared/domain/` хранит общие типы и коды, `shared/i18n/` — словари портала. Тексты игр лежат в `games/<slug>/i18n/`.
- Prisma создаётся только в `server/db/client.ts`. Защищённые actions и handlers проверяют `auth()` и роль на сервере. `proxy.ts` проверяет JWT через конфигурацию без Prisma.
- Для импортов между слоями используйте `@/`. Матрица разрешений — `docs/implementation/contracts/repo_structure_contract.md` §3. Клиентский код не импортирует серверные модули.

Перед добавлением логики найдите существующие helpers и компоненты. Извлекайте повторяющуюся логику по границам ответственности. Используйте доменные константы и коды из `shared/domain`, пользовательские тексты из словарей RU/EN.

## Обычная задача

1. Проверьте `git status`, запрос, связанные контракты и существующий код. Сохраните изменения пользователя.
2. Определите сложность. T0 — небольшая однозначная правка вне чувствительных зон. T1 — готовая задача. T2 — пробел спецификации, новая зависимость или изменение контракта данных/API. T3 — auth, права, секреты, миграции живых данных, разрушительные операции и другие чувствительные изменения. Укажите `Tier: T0|T1|T2|T3` и `CU: none`, если задача не входит в CU.
3. Проверьте DoR — ссылки открываются, acceptance проверяем, файлы названы, блокирующих TBD нет, API сверены с закреплёнными версиями. Для ввода, мутаций и безопасности определите пути H/N/S по `docs/meta/documentation_registry.md` §2.3.2a. При пробеле сначала уточните контракт или задачу.
4. Реализуйте минимальные изменения, добавьте тесты по профилю `lean`. При изменении поведения обновите связанные документы в той же задаче.
5. Запустите применимые проверки. Для TS — `npm run typecheck`, `npm run lint`; для логики, реестра и валидаторов — `npm run test`. Для зависимостей — `npm run deps:check`, для UI — `npm run tokens:check` и ручная проверка экранов.
6. Проверьте diff по запросу и контрактам. Для T3 и чувствительных runtime-изменений нужен независимый review, если среда позволяет. При отсутствии независимого ревью явно сообщите об этом. Коммит обычной задачи делайте по запросу пользователя.

## Запуск фазы через драйвер

Фаза запускается явно. Канон — `docs/implementation/contracts/phase_driver_contract.md` и `cu_boundary_scripts_contract.md`. Задачи и границы CU берите из `docs/implementation/phases/<ID>_tasks.md`.

- `node scripts/run-phase.mjs <ID> --environment cursor` выдаёт следующий CU и промпт. Проверьте DoR и допустимые пути. При блокирующем пробеле обновите документы до кода.
- Исполнитель CU реализует задачи, отмечает выполненные пункты и проверяет UI по строкам `UI:`. Роли architect/implementer/reviewer описывают ответственность. Используйте доступные средства среды и делегирование только при разрешении.
- На границе CU используйте `node scripts/cu-verify.mjs`, при необходимости `--full`, затем `node scripts/cu-commit.mjs stage --paths-file <файл>`. Проведите review и выполните `node scripts/cu-commit.mjs commit --paths-file <файл> --subject "<type(scope): subject>"`. Пути и логи хранятся в `.local/phase-runs/`.
- Во время прогона индекс и коммиты меняет только `cu-commit.mjs`. Production build выполняет pre-commit hook. При ошибке исправьте причину и повторите проверку, не обходите hook.
- Автокоммит допустим на завершённой границе CU с зелёной проверкой и review без блокеров. В обычной задаче используйте явный запрос на коммит.

## Review и Git

Проверяйте ожидаемое поведение по запросу и acceptance, затем diff. Приоритет — дефекты, безопасность, пропущенные H/N/S и несогласованная документация. Для docs и tooling достаточно diff-only; чувствительные зоны включают auth, API, Prisma, DB, proxy, env и конфигурацию безопасности. Зафиксируйте `Review:` с результатом.

Перед коммитом проверьте статус, diff и историю. Включайте только согласованные изменения, учитывая явно разрешённые пользовательские правки. Секреты и `.local/` не коммитьте. Сообщение — `<branch>: type(scope): subject`, до 120 символов. Не используйте push, amend, force, отключение hooks или изменение git config без отдельного разрешения.

## Навигация

- Карта документации — [docs/README.md](docs/README.md). Общие решения и контракты храните в разделах портала, обзор игры — в `docs/games/<slug>.md`, подробные материалы — в `docs/games/<slug>/`.
- Перед изменением механики игры прочитайте её обзор и `user-flows.md`, если они есть. Обновляйте затронутые сценарии вместе с поведением. При добавлении раздела или игры обновите карту. Для прототипов явно указывайте статус и границы реализации.

- Методология и профиль — `docs/meta/ai_first_methodology.md`, `docs/meta/project_quality_profile.md`.
- Архитектура и импорт — `docs/implementation/contracts/repo_structure_contract.md`.
- Игры — `docs/adding-a-game.md`, контракты manifest, routing и game kit.
- UI и переводы — `docs/design/DESIGN.md`, контракты design tokens и i18n.
- Проверки CI — `npm run docs:links`, `encoding:check`, `deps:check`, `build` по применимости.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
