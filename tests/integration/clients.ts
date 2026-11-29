import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/database.types';

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const adminClient = () =>
  createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, opts);
export const anonClient = () =>
  createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    opts,
  );

let n = 0;
/** Insert a minimal valid pending_payment order and return its id. */
export async function seedOrder(overrides: Record<string, unknown> = {}) {
  n += 1;
  const tag = `${Date.now()}-${n}`;
  const { data, error } = await adminClient()
    .from('orders')
    .insert({
      public_ref: `FK-T${tag}`,
      tracking_token_hash: `hash-${tag}`,
      idempotency_key: `idem-${tag}`,
      customer_name: 'Test Customer',
      customer_phone: '+2349059445993',
      fulfillment: 'pickup',
      subtotal_kobo: 90000,
      delivery_fee_kobo: 0,
      processing_fee_kobo: 1371,
      total_kobo: 91371,
      expires_at: new Date(Date.now() + 30 * 60000).toISOString(),
      ...overrides,
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}
