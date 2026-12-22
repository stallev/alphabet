import type { TimelineDictionary } from './ru';

export const en: TimelineDictionary = {
  catalog: {
    title: 'Event sets',
    lead: 'Pick a set for the game. Only published sets are shown here.',
    select: 'Choose a set',
    language: 'Event language: {language}',
    russianFallback:
      'The English version of this set is incomplete, so events are shown in Russian.',
    errorTitle: 'Could not show the sets',
  },
  dataset: {
    jesus: 'Life of Jesus',
    acts: 'Acts of the Apostles',
  },
  languages: {
    ru: 'Russian',
    en: 'English',
  },
  events: {
    one: '{count} event',
    few: '{count} events',
    many: '{count} events',
    other: '{count} events',
  },
  errors: {
    invalidRequest: 'The choice was not recognised. Refresh the list and pick a set again.',
    datasetUnavailable: 'This set is no longer available. Refresh the list and pick another.',
    datasetInvalid: 'The set is incomplete or damaged. Pick another set.',
    loadFailed: 'Could not load the sets. Try again.',
  },
  empty: {
    datasets: 'No published sets yet. Try reading again later.',
  },
  retry: 'Retry',
  loading: 'Loading sets…',
};
