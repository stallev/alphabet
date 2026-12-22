import { z } from 'zod';

/**
 * Строгие схемы двух источников Timeline v1.
 * Семантика v1 (счётчики, последовательность i, дубли) проверяется в data/normalize.ts.
 */

export const TIMELINE_SLUGS = ['jesus', 'acts'] as const;
export type TimelineSlug = (typeof TIMELINE_SLUGS)[number];

export const TIMELINE_VERSION = 1;

const nonEmptyString = z.string().refine((value) => value.trim().length > 0, {
  message: 'must not be empty',
});

export const timelineReferenceSchema = z.looseObject({
  book: nonEmptyString,
  chapter: z.number().int().positive(),
  verses: nonEmptyString,
});

export const timelineDateSchema = z
  .looseObject({
    from: z.number().int(),
    to: z.number().int(),
    certainty: z.literal('range'),
  })
  .refine((date) => date.from <= date.to, {
    message: 'from must not exceed to',
    path: ['from'],
  });

export const jesusEventSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  refs: z.array(timelineReferenceSchema),
  periodId: z.string(),
  order: z.number().int(),
  date: timelineDateSchema,
  summary: z.string(),
  sourceIds: z.array(z.string()),
});

export const jesusSourceSchema = z.array(jesusEventSchema);

export const actsEventSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  refs: z.array(timelineReferenceSchema),
  date: timelineDateSchema,
  summary: z.string(),
  sourceIds: z.array(z.string()),
  seq: z.number().int(),
  periodId: z.string(),
});

export const actsSourceSchema = z.looseObject({
  events: z.array(actsEventSchema),
});

export type JesusSource = z.infer<typeof jesusSourceSchema>;
export type ActsSource = z.infer<typeof actsSourceSchema>;
export type JesusEvent = z.infer<typeof jesusEventSchema>;
export type ActsEvent = z.infer<typeof actsEventSchema>;
export type TimelineReference = z.infer<typeof timelineReferenceSchema>;

export function parseJesusSource(raw: unknown): JesusSource {
  return jesusSourceSchema.parse(raw);
}

export function parseActsSource(raw: unknown): ActsSource {
  return actsSourceSchema.parse(raw);
}
