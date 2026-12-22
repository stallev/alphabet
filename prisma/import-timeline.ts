import fs from 'node:fs';
import path from 'node:path';

import {
  assertApplyProductionEnvironment,
  assertApplyTestEnvironment,
  formatDryRunReport,
  parseImportArgs,
  prepareAllSources,
  TIMELINE_SOURCE_PATHS,
} from '../games/timeline/data/prepare-import';
import { TimelineImportError } from '../games/timeline/data/normalize';
import type { TimelineSlug } from '../games/timeline/validators/source';

/**
 * Локальный импорт каталога Timeline.
 * Вход — только два фиксированных файла репозитория; произвольные пути, URL и команды не принимаются.
 * --dry-run не импортирует клиент БД. --apply-test / --apply-production проверяют окружение
 * до динамической загрузки singleton из server/db/client.ts.
 */

function readSource(slug: TimelineSlug): unknown {
  const filePath = path.resolve(process.cwd(), TIMELINE_SOURCE_PATHS[slug]);
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
}

async function main(): Promise<void> {
  const mode = parseImportArgs(process.argv.slice(2));
  const datasets = prepareAllSources(readSource);

  if (mode === 'dry-run') {
    for (const line of formatDryRunReport(datasets)) console.log(line);
    return;
  }

  if (mode === 'apply-test') {
    assertApplyTestEnvironment(process.env);
  } else {
    assertApplyProductionEnvironment(process.env, datasets);
  }

  const { prisma } = await import('../server/db/client');
  const { importCatalog } = await import('../games/timeline/server/import-catalog');

  try {
    const result = await importCatalog(prisma, datasets, { mode });
    console.log(
      `apply ${mode}: createdDatasets=${result.createdDatasets} skippedDatasets=${result.skippedDatasets} createdEvents=${result.createdEvents} skippedEvents=${result.skippedEvents}`,
    );
    for (const dataset of result.datasets) {
      console.log(
        `${dataset.slug} v${dataset.version}: ${dataset.status} published=${dataset.published} events=${dataset.events} refs=${dataset.references} groups=${dataset.groups}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  if (error instanceof TimelineImportError) {
    console.error(`import-timeline: ${error.message}`);
  } else {
    console.error('import-timeline: IMPORT_FAILED');
  }
  process.exitCode = 1;
});
