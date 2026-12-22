import type { DeepStringRecord } from '@/shared/i18n/types';

export const ru = {
  catalog: {
    title: 'Наборы событий',
    lead: 'Выберите набор для партии. Здесь показаны только опубликованные наборы.',
    select: 'Выберите набор',
    language: 'Язык событий: {language}',
    russianFallback:
      'Английская версия набора неполная, поэтому события показаны на русском.',
    errorTitle: 'Не удалось показать наборы',
  },
  dataset: {
    jesus: 'Жизнь Христа',
    acts: 'Деяния апостолов',
  },
  languages: {
    ru: 'русский',
    en: 'английский',
  },
  events: {
    one: '{count} событие',
    few: '{count} события',
    many: '{count} событий',
    other: '{count} события',
  },
  errors: {
    invalidRequest: 'Выбор не распознан. Обновите список и выберите набор снова.',
    datasetUnavailable: 'Этот набор больше недоступен. Обновите список и выберите другой.',
    datasetInvalid: 'Набор неполный или повреждён. Выберите другой набор.',
    loadFailed: 'Не удалось загрузить наборы. Повторите попытку.',
  },
  empty: {
    datasets: 'Опубликованных наборов пока нет. Повторите чтение позже.',
  },
  retry: 'Повторить',
  loading: 'Загружаем наборы…',
} as const;

export type TimelineDictionary = DeepStringRecord<typeof ru>;
