# R06 · Движок и программа

[Описание](R06_phase_description.md) · [PRD](../../games/timeline/prd.md) · [ADR-008](../../architecture/ADR-008-timeline.md) · [матрица H/N/S](../specs/timeline_acceptance.md) · [оркестратор](../../prompts/timeline-start.md). Обязательные инструкции для каждого CU — [исполнитель](../../prompts/timeline-implementer.md) и [независимый reviewer](../../prompts/timeline-reviewer.md). Начало после R05-CU2. Выполнять задачи сверху вниз. Каждая зависит от предыдущей, первая в CU2 требует коммит CU1. Files задаёт допустимые пути плюс этот файл. Для каждого пункта проверить его Acceptance и соответствующую часть H/N/S, весь набор строки обязателен на границе CU. Браузерные артефакты только в .local.

### R06-CU1 — feat(timeline): define match transitions scoring and clock · Review: reviewer · Smoke: none · Commit: auto

Состояние и расчёт игры. Smoke none отключает только отдельную остановку драйвера. Все строки UI обязательны для обоих агентов.

- [x] R06-T1 · T2 · Определить конфигурацию и типы команд движка · PRD: [E §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.1](../contracts/timeline_engine.md) · Spec: [acceptance §1.1](../specs/timeline_acceptance.md)
      Files: `games/timeline/logic/types.ts`, `games/timeline/validators/config{,.test}.ts`
      Acceptance: Допустимы 1 и 99, отклонены 0, 100, дубли режимов и активных имён. Флаги без таймера сохранены.
      Paths: H [E-H] · N [E-N] · S [E-S]
      Tests: [E §1.1](../specs/timeline_acceptance.md)

- [x] R06-T2 · T2 · Рассчитать базовые очки и бонус · PRD: [E §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.3](../contracts/timeline_engine.md) · Spec: [acceptance §1.2](../specs/timeline_acceptance.md)
      Files: `games/timeline/logic/scoring{,.test}.ts`
      Acceptance: Таблицы пяти режимов и все пороги §1.2 пройдены, этап 1 не получает бонуса.
      Paths: H [E-H] · N [E-N] · S [E-S]
      Tests: [E §1.1](../specs/timeline_acceptance.md)

- [x] R06-T3 · T2 · Вынести расчёт активного времени · PRD: [E §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.4](../contracts/timeline_engine.md) · Spec: [acceptance §1.2](../specs/timeline_acceptance.md)
      Files: `games/timeline/logic/clock{,.test}.ts`
      Acceptance: Проверить заморозку, отмену, равенство лимиту, остановку межблочного отсчёта и два этапа.
      Paths: H [E-H] · N [E-N] · S [E-S]
      Tests: [E §1.1](../specs/timeline_acceptance.md)

- [x] R06-T4 · T2 · Определить очередь, выбывание и победу · PRD: [E §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.3](../contracts/timeline_engine.md) · Spec: [acceptance §1.2](../specs/timeline_acceptance.md)
      Files: `games/timeline/logic/teams{,.test}.ts`
      Acceptance: Приоритет последней активной команды, выбывший лидер исключён, ничья и пропуск B пройдены.
      Paths: H [E-H] · N [E-N] · S [E-S]
      Tests: [E §1.1](../specs/timeline_acceptance.md)

- [x] R06-T5 · T2 · Собрать автомат переходов с защитой от повторов · PRD: [E §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.2](../contracts/timeline_engine.md) · Spec: [acceptance §1.2](../specs/timeline_acceptance.md)
      Files: `games/timeline/logic/match{,.test}.ts`, `games/timeline/logic/types.ts`
      Acceptance: Фикстуры с заранее проверенным исходом → decision, review, transition и finished. Повтор revision не изменяет счёт, ход передан один раз.
      Paths: H [E-H] · N [E-N] · S [E-S]
      Tests: [E §1.1](../specs/timeline_acceptance.md)

- [x] R06-T6 · T2 · Создать фабрику Zustand и формат снимка · PRD: [E §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.3](../contracts/timeline_client.md) · Spec: [acceptance §1.1](../specs/timeline_acceptance.md)
      Files: `games/timeline/store{,.test}.ts`, `games/timeline/validators/snapshot{,.test}.ts`
      Acceptance: Два экземпляра независимы, снимок без функций, недопустимые стадии и размеры отклонены. Подключение браузера отложено до F.
      Paths: H [E-H] · N [E-N] · S [E-S]
      Tests: [E §1.1](../specs/timeline_acceptance.md)

### R06-CU2 — feat(timeline): prepare deterministic questions for five modes · Review: reviewer · Smoke: none · Commit: auto

Генератор, решения и проверка плана. Smoke none отключает только отдельную остановку драйвера. Все строки UI обязательны для обоих агентов.

- [x] R06-T7 · T2 · Создать воспроизводимый выбор и штрафы · PRD: [G §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.1](../contracts/timeline_engine.md) · Spec: [generator §1.1](../specs/timeline_generator.md)
      Files: `games/timeline/logic/random{,.test}.ts`, `games/timeline/logic/candidates{,.test}.ts`
      Acceptance: seed 0 даёт заданный x, повтор идентичен. Испытать резерв и мягкие штрафы на синтетических примерах.
      Paths: H [G-H] · N [G-N] · S [G-S]
      Tests: [G §1.1](../specs/timeline_acceptance.md)

- [x] R06-T8 · T2 · Построить обе ветви сравнений · PRD: [G §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.2](../contracts/timeline_engine.md) · Spec: [generator §1.2](../specs/timeline_generator.md)
      Files: `games/timeline/logic/compare{,.test}.ts`
      Acceptance: Проверить каждое начало серии до пяти пар, carry наследует вторую карточку, PASS открывает fresh.
      Paths: H [G-H] · N [G-N] · S [G-S]
      Tests: [G §1.1](../specs/timeline_acceptance.md)

- [x] R06-T9 · T2 · Построить линии и независимые вставки · PRD: [G §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.3](../contracts/timeline_engine.md) · Spec: [generator §1.2](../specs/timeline_generator.md)
      Files: `games/timeline/logic/line{,.test}.ts`
      Acceptance: 10 вопросов → 4+4+2, ошибка сохраняет порядок без владельца, крайние позиции вставки доступны.
      Paths: H [G-H] · N [G-N] · S [G-S]
      Tests: [G §1.1](../specs/timeline_acceptance.md)

- [x] R06-T10 · T2 · Построить восстановление и исправление · PRD: [G §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.3](../contracts/timeline_engine.md) · Spec: [generator §1.2](../specs/timeline_generator.md)
      Files: `games/timeline/logic/order{,.test}.ts`
      Acceptance: Четвёрка перемешана, для пятёрки перебором доказано одно решение, соседний обмен отвергнут.
      Paths: H [G-H] · N [G-N] · S [G-S]
      Tests: [G §1.1](../specs/timeline_acceptance.md)

- [x] R06-T11 · T2 · Собрать план и независимый валидатор · PRD: [G §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.1](../contracts/timeline_engine.md) · Spec: [generator §1.3](../specs/timeline_generator.md)
      Files: `games/timeline/logic/prepare{,.test}.ts`, `games/timeline/logic/validate-plan{,.test}.ts`
      Acceptance: Неверная последняя ветка отклоняет весь план. Обе коллекции и 495 вопросов завершаются без зависания.
      Paths: H [G-H] · N [G-N] · S [G-S]
      Tests: [G §1.1](../specs/timeline_acceptance.md)

- [x] R06-T12 · T2 · Подключить проверку ответа к автомату · PRD: [G §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.2](../contracts/timeline_engine.md) · Spec: [generator §1.2](../specs/timeline_generator.md)
      Files: `games/timeline/logic/resolve{,.test}.ts`, `games/timeline/logic/match{,.test}.ts`, `games/timeline/logic/types.ts`
      Acceptance: Пользователь передаёт только выбор. Оба набора проходят пять режимов, включая ошибку, повтор и пограничный тайм-аут.
      Paths: H [G-H] · N [G-N] · S [G-S]
      Tests: [G §1.1](../specs/timeline_acceptance.md)
