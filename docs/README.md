# Документация Circle

Для изменения поведения конкретной игры начните с её сценариев. Для изменения общей оболочки, маршрутов или формата данных проверьте применимые решения и контракты. Приоритет источников установлен в [AGENTS.md](../AGENTS.md).

## Таймлайн · реализация

[PRD и требования](games/timeline/prd.md) · [аудит и снимки](games/timeline/ux-audit.md) · [решение](architecture/ADR-008-timeline.md) · [протокол приёмки выпуска](games/timeline/release-check.md) · [стартовый промпт](prompts/timeline-start.md). Фазы R05–R08 реализованы; выпуск и push не выполнялись.

| Фаза | Описание | Задачи |
|---|---|---|
| R05 | [Данные и портал](implementation/phases/R05_phase_description.md) | [Два CU](implementation/phases/R05_tasks.md) |
| R06 | [Движок и программа](implementation/phases/R06_phase_description.md) | [Два CU](implementation/phases/R06_tasks.md) |
| R07 | [Игровые экраны](implementation/phases/R07_phase_description.md) | [Два CU](implementation/phases/R07_tasks.md) |
| R08 | [Восстановление и выпуск](implementation/phases/R08_phase_description.md) | [Два CU](implementation/phases/R08_tasks.md) |

## Игры

| Игра | С чего начать | Дополнительные материалы |
|---|---|---|
| Алфавит | [Обзор и правила](games/alphabet.md) | [Интерфейс](games/alphabet/ui_components.md), [состояние](games/alphabet/state_management.md), [генерация вопросов](games/alphabet/ai_system.md) |
| Таймлайн · автономный прототип | [Обзор и принятые решения](games/timeline.md), [сценарии игры](games/timeline/user-flows.md) | [Открыть HTML](design/prototype/tiimeline/index.html), [начисления за каждый ответ](games/timeline/series-scoring.md), [ограничения хронологии](source_data/timeline/chronology-notes.md) |

У игры есть короткий обзор каталога `games/<slug>.md` по [шаблону](meta/templates/game_description.template.md). Подробности помещайте в `games/<slug>/`. Прототип можно начать со сценариев и добавить обзор при [подключении игры к порталу](adding-a-game.md).

В `user-flows.md` укажите статус, участников, цель, начальное состояние, действия и видимый результат. Отдельно опишите ошибки, отмену, тайм-аут, переход хода и завершение партии. Ссылайтесь на общие контракты там, где игра использует их без изменений.

## Общие разделы

Все пути ниже отсчитываются от `docs/`.

Для «Таймлайна» и «Алфавита» подготовлен [проект управления с телефонов капитанов](implementation/specs/mobile_control_options.md). Он сравнивает три варианта и описывает предлагаемый порядок внедрения.

| Раздел | Что здесь искать и хранить |
|---|---|
| [architecture](architecture/adr_index.md) | Архитектурные решения и их основания |
| [implementation/contracts](implementation/contracts/repo_structure_contract.md) | Границы модулей, интерфейсы и обязательства. Общая игровая оболочка описана в [контракте game kit](implementation/contracts/game_kit_contract.md) |
| [implementation/specs](implementation/specs/adding_a_game_spec.md) и `implementation/phases/` | Спецификации реализации, задачи фаз и границы CU |
| [design](design/DESIGN.md) | Визуальная система портала. В `design/prototype/` лежат работающие HTML-макеты |
| [guidelines](guidelines/README.md) и [general](general/README.md) | Правила разработки и пояснительные обзоры |
| [meta](meta/documentation_registry.md) | Методология, критерии готовности и проверки, [профиль качества](meta/project_quality_profile.md), шаблоны |
| `prompts/` | Инструкции запуска фаз и работы агентов |
| `source_data/<slug>/` | Исходные материалы и пояснения к данным конкретной игры |
| `examples/` и `archive/` | Примеры и исторические материалы. Актуальность сверяйте по ADR и контрактам |

Старые файлы верхнего уровня, включая [OVERVIEW.md](OVERVIEW.md) и [GAME_DESCRIPTION.md](GAME_DESCRIPTION.md), оставлены для совместимости со ссылками. Следуйте указанным в них переходам. При добавлении игры или раздела обновите эту карту и проверьте ссылки командой `npm run docs:links`.
