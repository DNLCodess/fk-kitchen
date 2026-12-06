import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import type { Database } from './database.types';

/** Supabase as the signed-in user (session in cookies). Reads only; writes go through the service role. */
export async function createServerSupabase() {
  // Request-time only: the auth client reads the clock (session expiry), which Cache Components
  // forbids during prerendering.
  await connection();
  const store = await cookies();
  return createServerClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) store.set(name, value, options);
        } catch {
          // Called from a Server Component render, where cookies are read-only; proxy.ts refreshes them.
        }
      },
    },
  });
}
