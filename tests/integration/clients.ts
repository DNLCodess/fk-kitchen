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

/** Test orders are clearly marked so they can be found and removed from the live database. */
export const TEST_REF_PREFIX = 'FK-TEST-';
/** Deliberately fake Nigerian number so a test order can never message a real person. */
export const TEST_PHONE = '+2348000000000';
/** Distinct fake numbers sharing TEST_PHONE's prefix (separate per-phone rate-limit buckets). */
export const testPhone = (n: number) => `+23480000000${String(n % 100).padStart(2, '0')}`;

/** Remove every order created by these tests (cascades to items, events, payments, refunds). */
export async function deleteTestOrders() {
  const db = adminClient();
  const { data: mine } = await db.from('orders').select('id, public_ref').or(`public_ref.like.${TEST_REF_PREFIX}%,customer_phone.like.+23480000000%`);
  if (mine?.length) {
    await db.from('rate_limits').delete().in('key', mine.flatMap((o) => [`verify:${o.id}`, `lookup:ref:${o.public_ref}`]));
  }
  await db.from('orders').delete().like('public_ref', `${TEST_REF_PREFIX}%`);
  await db.from('orders').delete().like('customer_phone', '+23480000000%');
  await db.from('rate_limits').delete().like('key', '%+23480000000%');
  await db.from('rate_limits').delete().like('key', '%:test-%');
}

let n = 0;
/** Insert a minimal valid pending_payment order and return its id. */
export async function seedOrder(overrides: Record<string, unknown> = {}) {
  n += 1;
  const tag = `${Date.now()}-${n}`;
  const { data, error } = await adminClient()
    .from('orders')
    .insert({
      public_ref: `${TEST_REF_PREFIX}${tag}`,
      tracking_token_hash: `hash-${tag}`,
      idempotency_key: `idem-${tag}`,
      customer_name: 'Automated Test',
      customer_phone: TEST_PHONE,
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
