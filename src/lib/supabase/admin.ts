import 'server-only';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { noMemoFetch } from './no-memo-fetch';

/** Server-only Supabase client using the secret key (bypasses RLS). Never import from client code. */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.');
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: noMemoFetch() },
  });
}
