import { loadEnvConfig } from '@next/env';

// Integration tests run against the Supabase DEV project configured in .env.local.
loadEnvConfig(process.cwd(), true);
process.env.APP_ENV = 'local';
for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY']) {
  if (!process.env[k]) throw new Error(`${k} missing: add it to .env.local (Supabase dev project).`);
}
