import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { applyVerification, type ApplyOutcome } from './confirm';
import { getPaystackClient } from './paystack';
import type { PaystackClient } from './paystack/types';

/** Ask Paystack about an order's payment now, record that we asked, and apply the answer. */
export async function verifyOrderPayment(
  orderId: string,
  via: 'verify' | 'reconcile',
  paystack: PaystackClient = getPaystackClient(),
): Promise<ApplyOutcome> {
  const db = createAdminClient();
  const { data: pay } = await db
    .from('payments')
    .select('id, reference, verify_count')
    .eq('order_id', orderId)
    .eq('kind', 'order')
    .single();
  if (!pay) return 'unknown_reference';
  // Count a check only once Paystack has actually answered (review I2): an outage is not a check.
  const tx = await paystack.verify(pay.reference);
  await db
    .from('payments')
    .update({ last_verified_at: new Date().toISOString(), verify_count: pay.verify_count + 1 })
    .eq('id', pay.id);
  return (await applyVerification(tx, via, db)).outcome;
}
