import { config } from 'dotenv';

// Integration tests run against the Supabase DEV project. Next skips .env.local when
// NODE_ENV=test, so load the files explicitly (.env.local wins over .env).
config({ path: ['.env.local', '.env'], quiet: true });
process.env.APP_ENV = 'local';
for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY']) {
  if (!process.env[k]) throw new Error(`${k} missing: add it to .env.local or .env (Supabase dev project).`);
}
