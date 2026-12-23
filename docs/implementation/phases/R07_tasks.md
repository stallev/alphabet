# R07 · Игровые экраны

[Описание](R07_phase_description.md) · [PRD](../../games/timeline/prd.md) · [ADR-008](../../architecture/ADR-008-timeline.md) · [матрица H/N/S](../specs/timeline_acceptance.md) · [оркестратор](../../prompts/timeline-start.md). Обязательные инструкции для каждого CU — [исполнитель](../../prompts/timeline-implementer.md) и [независимый reviewer](../../prompts/timeline-reviewer.md). Начало после R06-CU2. Выполнять задачи сверху вниз. Каждая зависит от предыдущей, первая в CU2 требует коммит CU1. Files задаёт допустимые пути плюс этот файл. Для каждого пункта проверить его Acceptance и соответствующую часть H/N/S, весь набор строки обязателен на границе CU. Браузерные артефакты только в .local.

### R07-CU1 — feat(timeline): build lobby and match controls · Review: reviewer · Smoke: none · Commit: auto

Настройка и подготовка. Smoke none отключает только отдельную остановку драйвера. Все строки UI обязательны для обоих агентов.

- [x] R07-T1 · T1 · Собрать программу в SettingsPanel · PRD: [L §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.1](../contracts/timeline_client.md) · Spec: [ui §1.1](../specs/timeline_ui.md)
      Files: `games/timeline/components/Program.tsx`, `games/timeline/components/Lobby.tsx`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: После перестановки и удаления количества сохраняются, insert доступен один раз, сводка точна.
      Paths: H [L-H] · N [L-N] · S [L-S]
      Tests: [L §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · управление пятью блоками

- [x] R07-T2 · T1 · Настроить команды, лимиты и флаги · PRD: [L §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.1](../contracts/timeline_client.md) · Spec: [ui §1.1](../specs/timeline_ui.md)
      Files: `games/timeline/components/TeamFields.tsx`, `games/timeline/components/Options.tsx`, `games/timeline/components/Lobby.tsx`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Проверить 3→2→3, 20 символов, дубли и восстановление speed после отключения таймера.
      Paths: H [L-H] · N [L-N] · S [L-S]
      Tests: [L §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · имена и валидация

- [x] R07-T3 · T1 · Связать запуск с получением данных и подготовкой · PRD: [L §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.2](../contracts/timeline_client.md) · Spec: [ui §1.1](../specs/timeline_ui.md)
      Files: `games/timeline/TimelineClient.tsx`, `games/timeline/store.ts`, `games/timeline/components/Lobby.tsx`, `games/timeline/usePreparation.ts`, `games/timeline/preparation.test.ts`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Два клика → один запрос. При NO_PLAN, смене версии и тайм-ауте остаются настройки, старый ответ игнорируется.
      Paths: H [L-H] · N [L-N] · S [L-S]
      Tests: [L §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · загрузка, отказ, повтор

- [x] R07-T4 · T1 · Расширить ScoreBoard и GameShell совместимо · PRD: [L §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.1](../contracts/timeline_client.md) · Spec: [ui §1.4](../specs/timeline_ui.md)
      Files: `shared/game-kit/ScoreBoard.tsx`, `shared/game-kit/GameShell.tsx`, `docs/implementation/contracts/game_kit_contract.md`, `games/timeline/components/Board.tsx`, `games/timeline/TimelineClient.tsx`
      Acceptance: Три команды с ошибками и именами, активная видна. Открытие окна выхода останавливает игру. Alphabet без изменения defaults.
      Paths: H [L-H] · N [L-N] · S [L-S]
      Tests: [L §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · табло /timeline и /alphabet

- [x] R07-T5 · T1 · Подключить готовность экрана, часы и паузу · PRD: [L §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.2](../contracts/timeline_client.md) · Spec: [ui §1.2](../specs/timeline_ui.md)
      Files: `games/timeline/components/Clock.tsx`, `games/timeline/components/Board.tsx`, `games/timeline/useClock.ts`, `games/timeline/clock-controller.test.ts`, `games/timeline/store.ts`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: На фиктивном времени проверить OPEN после показа и остановку при hidden. До CU2 выводить подготовленный каркас без OPEN пустого вопроса.
      Paths: H [L-H] · N [L-N] · S [L-S]
      Tests: [L §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · табло, номер блока и индикация

### R07-CU2 — feat(timeline): render all game modes and answer controls · Review: reviewer · Smoke: none · Commit: auto

Карточки и управление. Smoke none отключает только отдельную остановку драйвера. Все строки UI обязательны для обоих агентов.

- [x] R07-T6 · T1 · Карточки сравнения и выбор серии · PRD: [M §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.2](../contracts/timeline_engine.md) · Spec: [ui §1.2](../specs/timeline_ui.md)
      Files: `games/timeline/components/Compare.tsx`, `games/timeline/components/Card.tsx`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: 1/2 и стрелки решают пару, промежуточный успех открывает решение, на пятой нет продолжения.
      Paths: H [M-H] · N [M-N] · S [M-S]
      Tests: [M §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · compare и decision

- [x] R07-T7 · T1 · Отобразить линию и позиции вставки · PRD: [M §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.3](../contracts/timeline_engine.md) · Spec: [ui §1.2](../specs/timeline_ui.md)
      Files: `games/timeline/components/Line.tsx`, `games/timeline/components/Card.tsx`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Видны края, соседи и авторы, 6 карточек помещаются без горизонтальной прокрутки.
      Paths: H [M-H] · N [M-N] · S [M-S]
      Tests: [M §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · line и insert

- [x] R07-T8 · T1 · Добавить цепочку из четырёх событий · PRD: [M §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.3](../contracts/timeline_engine.md) · Spec: [ui §1.2](../specs/timeline_ui.md)
      Files: `games/timeline/components/Restore.tsx`, `games/timeline/components/Card.tsx`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Повтор не добавляет позицию, отмена сохраняет префикс, верный порядок даёт 30 без бонуса.
      Paths: H [M-H] · N [M-N] · S [M-S]
      Tests: [M §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · restore

- [x] R07-T9 · T1 · Подключить двухэтапное исправление · PRD: [M §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.3](../contracts/timeline_engine.md) · Spec: [ui §1.2](../specs/timeline_ui.md)
      Files: `games/timeline/components/Repair.tsx`, `games/timeline/components/Line.tsx`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Нужная карта исчезает из линии, +10 видны до второго ввода, тайм-аут сохраняет их.
      Paths: H [M-H] · N [M-N] · S [M-S]
      Tests: [M §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · repair оба этапа

- [x] R07-T10 · T1 · Унифицировать клавиши, фокус и кнопки · PRD: [M §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.2](../contracts/timeline_engine.md) · Spec: [ui §1.2](../specs/timeline_ui.md)
      Files: `games/timeline/components/AnswerControls.tsx`, `games/timeline/useInput.ts`, `games/timeline/logic/input{,.test}.ts`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Касание и клавиатура эквивалентны. Модификаторы, удержание, ввод под диалогом и двойное подтверждение безопасны.
      Paths: H [M-H] · N [M-N] · S [M-S]
      Tests: [M §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · клавиатура и касания

- [x] R07-T11 · T1 · Подключить пять режимов к игровому экрану · PRD: [M §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.2](../contracts/timeline_engine.md) · Spec: [ui §1.2](../specs/timeline_ui.md)
      Files: `games/timeline/TimelineClient.tsx`, `games/timeline/components/Board.tsx`, `games/timeline/store.ts`, `games/timeline/useClock.ts`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Вопрос реально виден до отсчёта, hidden на устройстве ставит на паузу. Доступны базовый разбор, NEXT, переходы и итог, все пять режимов проходимы подряд.
      Paths: H [M-H] · N [M-N] · S [M-S]
      Tests: [M §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · полная программа
