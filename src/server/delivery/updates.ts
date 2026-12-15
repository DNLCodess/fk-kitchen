import 'server-only';
import { serverEnv } from '@/lib/env';
import { ConflictError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { raiseAlert } from '@/server/alerts/alerts';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import type { StoreSettings } from '@/server/catalog/types';
import type { OrderStatus } from '@/server/orders/state-machine';
import { transitionOrder } from '@/server/orders/transition';
import { enqueueBooking } from './booking';
import { providerById } from './registry';
import { STATUS_RANK, type DeliveryProvider, type DeliveryUpdate } from './types';

type Deps = { settings?: StoreSettings };
const ACTIVE_ORDER: OrderStatus[] = ['paid', 'preparing', 'ready', 'out_for_delivery'];
/** The kitchen-side steps a rider pickup implies (each recorded as its own event). */
const TOWARDS_ROAD: Partial<Record<OrderStatus, OrderStatus>> = { paid: 'preparing', preparing: 'ready', ready: 'out_for_delivery' };
const POLL_EVERY_MS = 2 * 60_000;
const STALE_AFTER_MS = 15 * 60_000;

/**
 * Apply one rider update (spec §8.3, FR-19). Updates that don't move the delivery forward are
 * ignored (E27), except fresh rider details at the same step. The order follows the rider.
 */
export async function applyDeliveryUpdate(u: DeliveryUpdate, deps: Deps = {}): Promise<'applied' | 'ignored'> {
  void deps;
  const db = createAdminClient();
  const { data: d } = await db
    .from('deliveries')
    .select('id, order_id, provider, status, status_rank, rider_name, rider_phone, rebooked')
    .eq('provider_ref', u.providerRef)
    .not('status', 'in', '(failed,cancelled)') // a finished delivery never changes again
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!d) return 'ignored';
  const rank = STATUS_RANK[u.status];
  const newRider = u.rider && (u.rider.name !== d.rider_name || u.rider.phone !== d.rider_phone);
  if (rank < d.status_rank || (rank === d.status_rank && (u.status !== d.status || !newRider))) return 'ignored';

  const now = new Date().toISOString();
  const { data: moved } = await db
    .from('deliveries')
    .update({
      status: u.status,
      status_rank: rank,
      ...(u.rider ? { rider_name: u.rider.name, rider_phone: u.rider.phone } : {}),
      ...(u.eta ? { eta: u.eta.toISOString() } : {}),
      last_status_at: now,
      raw: u.raw as never,
    })
    .eq('id', d.id)
    .eq('status_rank', d.status_rank) // compare-and-set against a concurrent update
    .select('id');
  if (!moved?.length) return 'ignored';
  if (u.status === d.status) return 'applied'; // rider details only

  const { data: order } = await db.from('orders').select('id, public_ref, status, version, fulfillment').eq('id', d.order_id).single();
  if (!order) return 'applied';
  const actor = `delivery:${d.provider}`;
  switch (u.status) {
    case 'picked_up':
      await moveOrder(order.id, 'out_for_delivery', actor);
      break;
    case 'delivered':
      await moveOrder(order.id, 'out_for_delivery', actor);
      await moveOrder(order.id, 'delivered', actor);
      break;
    case 'failed':
      await flag(order, 'delivery_failed', 'The rider could not complete the drop-off. Call the customer, then re-deliver or cancel.');
      break;
    case 'cancelled': {
      if (!ACTIVE_ORDER.includes(order.status as OrderStatus) || order.status === 'out_for_delivery') {
        if (order.status === 'out_for_delivery') await flag(order, 'rider_cancelled', 'The rider cancelled after collecting the food. Call the rider and the customer.');
        break;
      }
      // E24: re-book once automatically; a second cancellation goes to the owner.
      const { data: earlier } = await db.from('deliveries').select('id').eq('order_id', order.id).eq('rebooked', true).limit(1);
      if (earlier?.length) await flag(order, 'rider_cancelled', 'The rider cancelled twice. Retry, use your own rider, or switch to pickup.');
      else {
        await db.from('deliveries').update({ rebooked: true }).eq('id', d.id);
        await enqueueBooking(order.id, 'rebook');
      }
      break;
    }
  }
  return 'applied';
}

/** Job handler for `process_delivery_event`: the stored, verified updates. */
export async function processDeliveryEvent(payload: Record<string, unknown>, deps: Deps = {}): Promise<void> {
  const db = createAdminClient();
  const { data: row } = await db.from('webhook_events').select('id, payload, processed_at').eq('id', Number(payload.webhookEventId)).single();
  if (!row || row.processed_at) return;
  const updates = ((row.payload as { updates?: (Omit<DeliveryUpdate, 'at' | 'eta'> & { at: string; eta?: string })[] }).updates ?? []).map((u) => ({
    ...u,
    at: new Date(u.at),
    eta: u.eta ? new Date(u.eta) : undefined,
  }));
  for (const u of updates) await applyDeliveryUpdate(u, deps);
  await db.from('webhook_events').update({ processed_at: new Date().toISOString() }).eq('id', row.id);
}

/**
 * Fallback for missing webhooks (FR-19, E28): ask the company about active deliveries every 2
 * minutes, and flag one we haven't heard about for 15 minutes. Own-rider deliveries are driven by
 * the owner's taps, so they are skipped.
 */
export async function pollDeliveries(
  now: Date = new Date(),
  deps: Deps & { providerFor?: (id: string) => DeliveryProvider | null; orderIds?: string[] } = {},
): Promise<void> {
  const db = createAdminClient();
  const settings = deps.settings ?? (await getStoreSettingsFresh());
  let q = db
    .from('deliveries')
    .select('id, provider, provider_ref, status, created_at, last_status_at, last_polled_at, orders!inner(id, public_ref, status, env, attention)')
    .in('status', ['booked', 'rider_assigned', 'picked_up'])
    .neq('provider', 'manual')
    .not('provider_ref', 'is', null)
    .eq('orders.env', serverEnv().appEnv);
  if (deps.orderIds) q = q.in('order_id', deps.orderIds);
  const { data: rows } = await q;
  for (const d of rows ?? []) {
    const lastPolled = d.last_polled_at ? new Date(d.last_polled_at).getTime() : 0;
    if (now.getTime() - lastPolled >= POLL_EVERY_MS) {
      const provider = (deps.providerFor ?? ((id: string) => providerById(id, settings)))(d.provider);
      try {
        if (provider) {
          await applyDeliveryUpdate(await provider.getStatus(d.provider_ref!), deps);
          await db.from('deliveries').update({ last_polled_at: now.toISOString() }).eq('id', d.id);
          continue;
        }
      } catch (e) {
        console.warn(`[delivery] poll failed for ${d.provider_ref}:`, e instanceof Error ? e.message : e);
      }
    }
    // "Heard from" = a status change or a successful poll.
    const heard = Math.max(...[d.created_at, d.last_status_at, d.last_polled_at].filter(Boolean).map((t) => new Date(t!).getTime()));
    const order = d.orders as unknown as { id: string; public_ref: string; attention: string | null };
    if (now.getTime() - heard > STALE_AFTER_MS && !order.attention) {
      await flag(order, 'delivery_stale', 'No update from the delivery company for 15 minutes. Call the rider or the company.');
    }
  }
}

async function moveOrder(orderId: string, target: OrderStatus, actor: string) {
  const db = createAdminClient();
  for (let i = 0; i < 6; i++) {
    const { data: o } = await db.from('orders').select('status, version, fulfillment').eq('id', orderId).single();
    const status = o!.status as OrderStatus;
    if (status === target) return;
    const next = target === 'delivered' && status === 'out_for_delivery' ? 'delivered' : TOWARDS_ROAD[status];
    if (!next) return; // cancelled, finished, or not on the way: leave it for the owner
    try {
      await transitionOrder(db, { orderId, from: status, to: next, expectedVersion: o!.version, actor, fulfillment: o!.fulfillment });
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
    }
  }
}

async function flag(order: { id: string; public_ref: string }, attention: 'delivery_failed' | 'rider_cancelled' | 'delivery_stale', note: string) {
  await createAdminClient().from('orders').update({ attention, attention_note: note }).eq('id', order.id);
  await raiseAlert(attention, order.id, { ref: order.public_ref, detail: note });
}
