import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { enqueueJob } from '@/server/jobs/queue';
import { raiseAlert } from '@/server/alerts/alerts';
import { applyVerification } from './confirm';
import { getPaystackClient, paystackWebhookSecret } from './paystack';
import { verifyPaystackSignature } from './paystack/signature';

type PaystackEvent = { event?: string; data?: Record<string, unknown> & { id?: unknown; reference?: unknown } };

/**
 * Store a signed Paystack event once and queue it (spec §9.2). Returns fast; the work happens in
 * the `process_paystack_event` job. Unsigned or badly signed requests store nothing (NFR-S1).
 */
export async function receivePaystackWebhook(rawBody: string, signature: string | null): Promise<{ status: 200 | 401 }> {
  if (!verifyPaystackSignature(rawBody, signature, paystackWebhookSecret())) return { status: 401 };
  let event: PaystackEvent;
  try {
    event = JSON.parse(rawBody) as PaystackEvent;
  } catch {
    return { status: 200 }; // signed but unreadable: acknowledge so Paystack stops retrying
  }
  const name = String(event.event ?? 'unknown');
  const key = `${name}:${String(event.data?.id ?? event.data?.reference ?? '')}`;
  const db = createAdminClient();
  const { data: inserted, error } = await db
    .from('webhook_events')
    .insert({ source: 'paystack', event_key: key, signature_ok: true, payload: event as never })
    .select('id')
    .maybeSingle();
  if (error && error.code !== '23505') throw new Error(`Could not store webhook: ${error.message}`);
  // On a repeat (23505) look the event up and enqueue anyway: if the first attempt stored it but
  // failed to queue it, Paystack's retry must not be dropped (review I4). The dedupe key keeps
  // this idempotent when the job already exists.
  const id =
    inserted?.id ??
    (await db.from('webhook_events').select('id, processed_at').eq('source', 'paystack').eq('event_key', key).maybeSingle()).data
      ?.id;
  if (id !== undefined) await enqueueJob('process_paystack_event', { webhookEventId: id }, { dedupeKey: `pse:${id}` });
  return { status: 200 };
}

/** Job handler. Never trusts the payload for money: charge.success is re-verified with Paystack. */
export async function processPaystackEvent(payload: Record<string, unknown>): Promise<void> {
  const db = createAdminClient();
  const id = Number(payload.webhookEventId);
  const { data: row } = await db.from('webhook_events').select('id, payload, processed_at').eq('id', id).single();
  if (!row || row.processed_at) return;
  const event = row.payload as PaystackEvent;
  const data = event.data ?? {};

  try {
    switch (event.event) {
      case 'charge.success': {
        if (typeof data.reference === 'string' && data.reference) {
          const tx = await getPaystackClient().verify(data.reference);
          await applyVerification(tx, 'webhook', db);
        }
        break;
      }
      case 'charge.dispute.create': {
        const tx = data.transaction as { reference?: unknown } | undefined;
        const reference = typeof tx?.reference === 'string' ? tx.reference : typeof data.reference === 'string' ? data.reference : null;
        if (reference) {
          const { data: pay } = await db.from('payments').select('order_id').eq('reference', reference).maybeSingle();
          if (pay) {
            const note = 'The customer opened a dispute with their bank. Respond in the Paystack dashboard.';
            await db.from('orders').update({ attention: 'dispute', attention_note: note }).eq('id', pay.order_id);
            const { data: o } = await db.from('orders').select('public_ref').eq('id', pay.order_id).single();
            await raiseAlert('dispute', pay.order_id, { ref: o?.public_ref, detail: note });
          }
        }
        break;
      }
      case 'refund.processed':
      case 'refund.failed': {
        // Refunds are created by the owner dashboard (phase 3); update one if we know it.
        const ref = data.id ?? data.refund_reference;
        if (ref !== undefined) {
          await db
            .from('refunds')
            .update({ status: event.event === 'refund.processed' ? 'processed' : 'failed' })
            .eq('provider_ref', String(ref));
        }
        break;
      }
      default:
        break;
    }
    await db.from('webhook_events').update({ processed_at: new Date().toISOString(), error: null }).eq('id', id);
  } catch (e) {
    await db.from('webhook_events').update({ error: e instanceof Error ? e.message : String(e) }).eq('id', id);
    throw e; // the job retries on its schedule
  }
}
