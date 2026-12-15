import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import { enqueueJob } from '@/server/jobs/queue';
import { providerById } from './registry';
import type { DeliveryProvider } from './types';

/**
 * Spec §9.2: verify with the adapter, store once per event key, queue, answer fast. Unverified
 * requests store nothing.
 */
export async function receiveDeliveryWebhook(
  providerId: string,
  request: Request,
  deps: { settings?: StoreSettings; provider?: DeliveryProvider | null } = {},
): Promise<{ status: 200 | 401 | 404 }> {
  const provider = deps.provider !== undefined ? deps.provider : providerById(providerId, deps.settings ?? (await getStoreSettingsFresh()));
  if (!provider || !provider.capabilities.webhooks) return { status: 404 };
  let parsed;
  try {
    parsed = await provider.parseWebhook(request);
  } catch {
    return { status: 401 };
  }
  const source = `delivery:${providerId}`;
  const db = createAdminClient();
  const { data: inserted, error } = await db
    .from('webhook_events')
    .insert({ source, event_key: parsed.eventKey, signature_ok: true, payload: { updates: parsed.updates } as never })
    .select('id')
    .maybeSingle();
  if (error && error.code !== '23505') throw new Error(`Could not store the delivery webhook: ${error.message}`);
  // A repeat is looked up and queued anyway (the dedupe key keeps it single), as for Paystack.
  const id = inserted?.id ?? (await db.from('webhook_events').select('id').eq('source', source).eq('event_key', parsed.eventKey).maybeSingle()).data?.id;
  if (id !== undefined) await enqueueJob('process_delivery_event', { webhookEventId: id }, { dedupeKey: `pde:${id}` });
  return { status: 200 };
}
