# Timeline · контракт данных и публикации

Область — Prisma, импорт, DAL, публичное чтение. [ADR-008](../../architecture/ADR-008-timeline.md) · [спецификация](../specs/timeline_data.md) · [приёмка D/P](../specs/timeline_acceptance.md). Проверено по Prisma 7.10.1, Zod 4.6.7, Next 16.5.3.

## §1.1 Модели

Имена Prisma совпадают с таблицами, строки Text, порядок и годы Int, обязательны все поля кроме отмеченных ?. Никаких внешних ключей к Alphabet. Для минимальной схемы версия — часть составного ключа, без суррогатных ID.

|Модель|Поля|Ключи|
|---|---|---|
|TimelineDataset|slug, version Int, published Boolean default false, checksum, metadata Json|PK (slug,version), частичный UNIQUE (slug) WHERE published через SQL миграции|
|TimelineEvent|slug, version, externalId, sourceOrder Int, chronologyOrder Int, periodId, dateFrom Int, dateTo Int, certainty, metadata Json|PK (slug,version,externalId), два UNIQUE (slug,version,sourceOrder) и (slug,version,chronologyOrder)|
|TimelineEventTranslation|slug, version, externalId, locale, title, summary|PK (slug,version,externalId,locale)|
|TimelineEventReference|slug, version, externalId, position Int, book, chapter Int, verses|PK (slug,version,externalId,position)|
|TimelineChronologyRule|slug, version, groupId, externalId|PK (slug,version,groupId,externalId), индекс (slug,version,externalId)|

Event → Dataset по первым двум полям, три дочерние модели → Event по первым трём полям ключа Event, везде FK RESTRICT update/delete. Правило — членство в группе, несколько групп у события допустимы. В SQL CHECK version > 0, dateFrom ≤ dateTo, оба порядка > 0, position ≥ 0, chapter > 0, locale IN ('ru','en'). Точные правила и индексация в спецификации. Версия неизменяема кроме published. Переключение целиком в транзакции. Откат публикации обратным переключением. Никаких таблиц партий.

## §1.2 Импорт

Вход только два фиксированных пути репозитория и версия правил v1. Формат и проверки [§1.1–1.3](../specs/timeline_data.md). Обе коллекции валидировать полностью до записи. Единственная мутация содержимого наборов — локальный импорт с явным флагом. Не принимать URL, содержимое из запроса, произвольные пути или команды. H — запись двух версий с итоговыми счётчиками. N — любое нарушение прерывает обе записи, вывод кода, slug, индекса и пути поля без payload. S — запрет неизвестного окружения, повторная команда не меняет чужие данные. Автономный запуск включает [миграцию схемы рабочей БД](../../prompts/timeline-start.md) после коммита R05-CU1. Сразу после проверки миграции тот же запуск разрешает первичный импорт и публикацию jesus v1 и acts v1 по [§1.5](../specs/timeline_data.md). Существующие записи неизменяемы, включая статус ранее снятой публикации.

## §1.3 Публичный интерфейс

Только чтение. Server Actions игры `listDatasets(locale)` и `getDataset({slug,version,locale})` с директивой use server, server-only DAL. Локаль из props, повторная строгая валидация ru|en, slug jesus|acts, version положительное целое Int32, лишние поля запрещены. Публичный доступ для гостя и любой роли одинаков. На сервере всегда WHERE published=true, для детали также slug AND version. Черновик, отсутствующая и снятая версия → NOT_AVAILABLE без подтверждения существования. Нет API импорта, сырых ORM-объектов, обхода DAL или доверия к роли из клиента.

Возврат `{ok:true,data} | {ok:false,code}`. Список — массив по jesus, acts с `{slug,version,count,contentLocale}`, названия по slug из словаря. Деталь — та же запись плюс `events:[{id,title,rank,reference,groups:string[]}]` по возрастанию rank. id = externalId, rank = chronologyOrder, reference — первая ссылка «book chapter:verses», groups отсортированы по ID. Проверить DTO также на клиенте до планирования. При неполной EN-версии весь набор ru, отдельное уведомление. Нет RU или неполный набор → INVALID_DATA. Запрещены metadata, summary, служебные ошибки и секреты в DTO.

|Код|Ключ RU/EN|Реакция|
|---|---|---|
|BAD_INPUT|errors.invalidRequest|Сбросить недействительный выбор, перечитать каталог|
|NOT_AVAILABLE|errors.datasetUnavailable|Обновить список, сохранить прочие настройки, запросить новый выбор|
|INVALID_DATA|errors.datasetInvalid|Остановить старт, предложить смену набора|
|READ_FAILED|errors.loadFailed|Повтор без автозапуска|
|Пустой список|empty.datasets|Скрыть запуск, дать повтор|

Проверка — тесты DAL с фильтром видимости, проекция точного множества ключей, смена публикации между списком и запуском, сборка без Prisma в клиенте.
