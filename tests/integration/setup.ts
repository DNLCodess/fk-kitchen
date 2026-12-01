import { config } from 'dotenv';

// FK-Kitchen is a single Supabase project used for BOTH development and production.
// These tests insert (and then delete) rows there, so they must never run unattended.
if (process.env.CI) {
  throw new Error('Database tests write to the live FK-Kitchen project and are disabled in CI. Run `pnpm test:int` locally.');
}

// Integration tests run against FK-Kitchen (dev AND production). Next skips .env.local when
// NODE_ENV=test, so load the files explicitly (.env.local wins over .env).
config({ path: ['.env.local', '.env'], quiet: true });
process.env.APP_ENV = 'local';
for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY']) {
  if (!process.env[k]) throw new Error(`${k} missing: add it to .env.local or .env (FK-Kitchen Supabase project).`);
}
