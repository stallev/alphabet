import { config } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

// Load .env.local first (Next.js convention), then fall back to .env
config({ path: '.env.local', quiet: true });
config({ quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DIRECT_URL'),
  },
});
