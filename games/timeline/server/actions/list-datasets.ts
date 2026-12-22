'use server';
import 'server-only';

import { listPublishedDatasets } from '@/games/timeline/server/catalog.server';
import {
  listDatasetsInputSchema,
  type ListDatasetsResponse,
} from '@/games/timeline/validators/catalog';

/**
 * Публичное чтение каталога Timeline: одинаково для гостя и любой роли,
 * без проверки сессии. Вход валидируется строго, наружу отдаются только DTO
 * или код ошибки.
 */
export async function listDatasets(locale: unknown): Promise<ListDatasetsResponse> {
  const input = listDatasetsInputSchema.safeParse({ locale });
  if (!input.success) return { ok: false, code: 'BAD_INPUT' };

  try {
    return await listPublishedDatasets(input.data.locale);
  } catch {
    return { ok: false, code: 'READ_FAILED' };
  }
}
