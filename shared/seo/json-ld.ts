/**
 * Сериализует JSON-LD для вставки в `<script type="application/ld+json">`.
 *
 * Экранирует `<`, чтобы содержимое не могло закрыть script-тег или открыть
 * новый HTML-элемент при подстановке текста из данных.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
