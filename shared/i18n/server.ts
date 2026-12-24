import 'server-only';

import { cookies, headers } from 'next/headers';

import { ACTIVE_LOCALES } from '@/shared/domain/locale';

import { LOCALE_COOKIE } from './constants';
import { en } from './dictionaries/en';
import { ru } from './dictionaries/ru';
import { resolveLocale } from './resolve-locale';
import type { Dictionary } from './types';

type ActiveLocale = (typeof ACTIVE_LOCALES)[number];

function isActiveLocale(value: string | null | undefined): value is ActiveLocale {
  return value === 'ru' || value === 'en';
}

export function getDictionaryByLocale(locale: ActiveLocale): Dictionary {
  return locale === 'en' ? en : ru;
}

export async function getLocale(): Promise<ActiveLocale> {
  const headerStore = await headers();
  const headerLocale = headerStore.get('x-locale');
  if (isActiveLocale(headerLocale)) {
    return headerLocale;
  }

  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(LOCALE_COOKIE)?.value;
  const acceptLanguage = headerStore.get('accept-language') ?? '';

  return resolveLocale(cookieValue, acceptLanguage) as ActiveLocale;
}

export async function getDictionary(): Promise<Dictionary> {
  const locale = await getLocale();
  return getDictionaryByLocale(locale);
}
