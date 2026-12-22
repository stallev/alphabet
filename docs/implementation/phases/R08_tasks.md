# R08 · Восстановление и выпуск

[Описание](R08_phase_description.md) · [PRD](../../games/timeline/prd.md) · [ADR-008](../../architecture/ADR-008-timeline.md) · [матрица H/N/S](../specs/timeline_acceptance.md) · [оркестратор](../../prompts/timeline-start.md). Обязательные инструкции для каждого CU — [исполнитель](../../prompts/timeline-implementer.md) и [независимый reviewer](../../prompts/timeline-reviewer.md). Начало после R07-CU2. Выполнять задачи сверху вниз. Каждая зависит от предыдущей, первая в CU2 требует коммит CU1. Files задаёт допустимые пути плюс этот файл. Для каждого пункта проверить его Acceptance и соответствующую часть H/N/S, весь набор строки обязателен на границе CU. Браузерные артефакты только в .local.

### R08-CU1 — feat(timeline): add match recovery feedback and replay · Review: reviewer · Smoke: none · Commit: auto

Завершение и восстановление. Smoke none отключает только отдельную остановку драйвера. Все строки UI обязательны для обоих агентов.

- [ ] R08-T1 · T1 · Детализировать разбор и переходы · PRD: [F §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.2](../contracts/timeline_engine.md) · Spec: [ui §1.3](../specs/timeline_ui.md)
      Files: `games/timeline/components/Result.tsx`, `games/timeline/components/Board.tsx`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Видны ссылка, выбор, база, бонус, автор, имя следующей команды. Автопереход и NEXT не дублируются.
      Paths: H [F-H] · N [F-N] · S [F-S]
      Tests: [F §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · разбор, серия и переход

- [ ] R08-T2 · T1 · Оформить правила, программу и сброс · PRD: [F §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.4](../contracts/timeline_client.md) · Spec: [ui §1.3](../specs/timeline_ui.md)
      Files: `games/timeline/components/Dialogs.tsx`, `games/timeline/TimelineClient.tsx`, `games/timeline/store.ts`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Закрытие вложенного диалога восстанавливает паузу, подтверждённый сброс очищает партию.
      Paths: H [F-H] · N [F-N] · S [F-S]
      Tests: [F §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · диалоги и выход

- [ ] R08-T3 · T1 · Настроить сигналы отдельно · PRD: [F §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.1](../contracts/timeline_client.md) · Spec: [ui §1.3](../specs/timeline_ui.md)
      Files: `games/timeline/components/Feedback.tsx`, `games/timeline/useFeedback.ts`, `games/timeline/components/Options.tsx`, `games/timeline/components/Dialogs.tsx`, `games/timeline/TimelineClient.tsx`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Оба теста эффектов работают, выключение и reduced motion соблюдены, без Web Audio игра идёт.
      Paths: H [F-H] · N [F-N] · S [F-S]
      Tests: [F §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · проверка эффектов и ответ

- [ ] R08-T4 · T1 · Добавить встроенный финал и реванш · PRD: [F §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.4](../contracts/timeline_client.md) · Spec: [ui §1.4](../specs/timeline_ui.md)
      Files: `shared/game-kit/VictoryScreen.tsx`, `docs/implementation/contracts/game_kit_contract.md`, `games/timeline/components/Final.tsx`, `games/timeline/TimelineClient.tsx`, `games/timeline/store.ts`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Ничья и досрочная победа оставляют разбор, Enter его не закрывает, реванш обнуляет счёт с новым seed.
      Paths: H [F-H] · N [F-N] · S [F-S]
      Tests: [F §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · финал /timeline и /alphabet

- [ ] R08-T5 · T1 · Проверять и восстанавливать снимок · PRD: [F §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.3](../contracts/timeline_client.md) · Spec: [ui §1.3](../specs/timeline_ui.md)
      Files: `games/timeline/logic/replay{,.test}.ts`, `games/timeline/validators/snapshot{,.test}.ts`, `games/timeline/storage{,.test}.ts`
      Acceptance: Идентичный replay без сигналов, изменённый счёт отвергнут, исключения storage и повреждение обработаны.
      Paths: H [F-H] · N [F-N] · S [F-S]
      Tests: [F §1.1](../specs/timeline_acceptance.md)

- [ ] R08-T6 · T1 · Подключить F5 и очистку · PRD: [F §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.3](../contracts/timeline_client.md) · Spec: [ui §1.3](../specs/timeline_ui.md)
      Files: `games/timeline/components/Resume.tsx`, `games/timeline/useCheckpoint.ts`, `games/timeline/TimelineClient.tsx`, `games/timeline/store.ts`, `games/timeline/i18n/{ru,en}.ts`
      Acceptance: Восстановление на паузе во всех пяти состояниях F-H, сброс удаляет ключ, реванш сохраняет имена.
      Paths: H [F-H] · N [F-N] · S [F-S]
      Tests: [F §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 360,768,1280 · F5 и восстановление

### R08-CU2 — test(timeline): verify complete programs and portal regressions · Review: reviewer · Smoke: none · Commit: auto

Приёмка релиза. Smoke none отключает только отдельную остановку драйвера. Все строки UI обязательны для обоих агентов.

- [ ] R08-T7 · T1 · Зафиксировать эталонные партии · PRD: [Q §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.3](../contracts/timeline_engine.md) · Spec: [acceptance §1.2](../specs/timeline_acceptance.md)
      Files: `games/timeline/logic/golden.test.ts`
      Acceptance: Все примеры §1.2 проходят с точными значениями и очередью на каждом шаге.
      Paths: H [Q-H] · N [Q-N] · S [Q-S]
      Tests: [Q §1.1](../specs/timeline_acceptance.md)

- [ ] R08-T8 · T1 · Провести массовый прогон · PRD: [Q §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [engine §1.1](../contracts/timeline_engine.md) · Spec: [acceptance §1.3](../specs/timeline_acceptance.md)
      Files: `games/timeline/logic/generator-stress.test.ts`
      Acceptance: 2000 программ и два максимума, отчёт с seed и распределением, ноль нарушений. Длинный прогон включать явно через TIMELINE_STRESS=1.
      Paths: H [Q-H] · N [Q-N] · S [Q-S]
      Tests: [Q §1.1](../specs/timeline_acceptance.md)

- [ ] R08-T9 · T2 · Проверить отказоустойчивость и локализацию · PRD: [Q §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.3](../contracts/timeline_client.md) · Spec: [acceptance §1.1](../specs/timeline_acceptance.md)
      Files: `games/timeline/storage.test.ts`, `games/timeline/store.test.ts`, `games/timeline/i18n/parity.test.ts`
      Acceptance: Тесты структуры словарей, повреждения снимка, квоты и повтора действий пройдены. Проследить игру без сети после OPEN.
      Paths: H [Q-H] · N [Q-N] · S [Q-S]
      Tests: [Q §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 320,360,390,768,1024,1280,1440,1920 · RU/EN и offline

- [ ] R08-T10 · T2 · Провести визуальную приёмку и регрессию · PRD: [Q §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.1](../contracts/timeline_client.md) · Spec: [acceptance §1.3](../specs/timeline_acceptance.md)
      Files: `docs/games/timeline/release-check.md`, `games/timeline/components/**`, `games/timeline/logic/**`, `games/timeline/i18n/**`, `games/timeline/store{,.test}.ts`, `games/timeline/use*.ts`, `games/timeline/TimelineClient.tsx`, `games/timeline/storage{,.test}.ts`
      Acceptance: Разрешены только исправления воспроизведённых дефектов приёмки с регрессионным тестом. Протокол по всем экранам и ширинам, каталог и Alphabet, клавиатура, контраст, без открытых блокеров.
      Paths: H [Q-H] · N [Q-N] · S [Q-S]
      Tests: [Q §1.1](../specs/timeline_acceptance.md)
      UI: /timeline · roles: public · widths: 320,360,390,768,1024,1280,1440,1920 · матрица §1.3, / и /alphabet

- [ ] R08-T11 · T2 · Сверить документацию с выпуском · PRD: [Q §1.2](../../games/timeline/prd.md) · ADR: [008](../../architecture/ADR-008-timeline.md) · Contract: [client §1.4](../contracts/timeline_client.md) · Spec: [acceptance §1.1](../specs/timeline_acceptance.md)
      Files: `docs/games/timeline.md`, `docs/games/timeline/user-flows.md`, `docs/games/timeline/release-check.md`, `docs/README.md`
      Acceptance: Статус и фактические границы отражены, все требования связаны с доказательствами, ссылки и encoding проходят.
      Paths: H [Q-H] · N [Q-N] · S [Q-S]
      Tests: [Q §1.1](../specs/timeline_acceptance.md)
