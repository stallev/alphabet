'use server';
import 'server-only';

import { getPublishedDataset } from '@/games/timeline/server/catalog.server';
import {
  getDatasetInputSchema,
  type GetDatasetResponse,
} from '@/games/timeline/validators/catalog';

/**
 * Публичное чтение одного опубликованного набора: без проверки сессии,
 * строгая схема входа, наружу только DTO или код ошибки.
 */
export async function getDataset(request: unknown): Promise<GetDatasetResponse> {
  const input = getDatasetInputSchema.safeParse(request);
  if (!input.success) return { ok: false, code: 'BAD_INPUT' };

  try {
    return await getPublishedDataset(input.data);
  } catch {
    return { ok: false, code: 'READ_FAILED' };
  }
}
