import { defineGame } from '@/shared/game-kit/manifest';

import { TIMELINE_MANIFEST } from './manifest-data';

export { TIMELINE_MANIFEST } from './manifest-data';

export default defineGame({
  manifest: TIMELINE_MANIFEST,
  loadPage: () => import('./page'),
});
