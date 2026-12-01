import 'server-only';
import { serverEnv } from '@/lib/env';
import { ConflictError, InvalidTransitionError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { lagosDateAt } from '@/lib/time';
import type { Fulfillment, OrderStatus } from '@/server/orders/state-machine';
import type { StoreSettings } from '@/server/catalog/types';
import { cancelBookedDelivery, enqueueBooking } from '@/server/delivery/booking';
import type { DeliveryProvider, NormalizedStatus } from '@/server/delivery/types';
import { transitionOrder } from '@/server/orders/transition';
import type { RefundFault } from '@/server/payments/refund-amount';
import { checkRefund, refundTopUps, requestRefund } from '@/server/payments/refunds';

export type BoardOrder = {
  id: string;
  ref: string;
  status: OrderStatus;
  version: number;
  fulfillment: Fulfillment;
  createdAt: string;
  paidAt: string | null;
  items: { name: string; qty: number }[];
  totalKobo: number;
  customerName: string;
  customerPhone: string;
  attention: string | null;
  attentionNote: string | null;
  /** The current delivery attempt (FR-25), or null for pickup / not booked yet. */
  delivery: { status: NormalizedStatus; riderName: string | null; riderPhone: string | null; provider: string; eta: string | null } | null;
};

export type OrderDetail = BoardOrder & {
  /** Typed address, pin and rider notes (owner sees both, E8). */
  dropoff: { address: string; lat: number | null; lng: number | null; notes: string | null } | null;
  trackingUrl: string | null;
  email: string | null;
  events: { to: OrderStatus; at: string; actor: string }[];
  payment: { status: string; channel: string | null; paidAt: string | null; reference: string } | null;
  refunds: { amountKobo: number; status: string; fault: string; createdAt: string }[];
  processingFeeKobo: number;
};

const ACTIVE: OrderStatus[] = ['paid', 'preparing', 'ready', 'out_for_delivery'];
const DONE: OrderStatus[] = ['picked_up', 'delivered', 'cancelled'];
const COLUMNS =
  'id, public_ref, status, version, fulfillment, created_at, paid_at, total_kobo, customer_name, customer_phone, attention, attention_note, order_items(name_snapshot, quantity), deliveries(status, rider_name, rider_phone, provider, eta, tracking_url, created_at)';

type Row = {
  id: string;
  public_ref: string;
  status: OrderStatus;
  version: number;
  fulfillment: Fulfillment;
  created_at: string;
  paid_at: string | null;
  total_kobo: number;
  customer_name: string;
  customer_phone: string;
  attention: string | null;
  attention_note: string | null;
  order_items: { name_snapshot: string; quantity: number }[];
  deliveries: { status: NormalizedStatus; rider_name: string | null; rider_phone: string | null; provider: string; eta: string | null; tracking_url: string | null; created_at: string }[];
};

/** The newest delivery attempt: an active one if there is one. */
const currentDelivery = (r: Row) => {
  const sorted = [...(r.deliveries ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return sorted.find((d) => d.status !== 'failed' && d.status !== 'cancelled') ?? sorted[0] ?? null;
};

const toBoardOrder = (r: Row): BoardOrder => ({
  id: r.id,
  ref: r.public_ref,
  status: r.status,
  version: r.version,
  fulfillment: r.fulfillment,
  createdAt: r.created_at,
  paidAt: r.paid_at,
  items: r.order_items.map((i) => ({ name: i.name_snapshot, qty: i.quantity })),
  totalKobo: Number(r.total_kobo),
  customerName: r.customer_name,
  customerPhone: r.customer_phone,
  attention: r.attention,
  attentionNote: r.attention_note,
  delivery: (() => {
    const d = r.fulfillment === 'delivery' ? currentDelivery(r) : null;
    return d ? { status: d.status, riderName: d.rider_name, riderPhone: d.rider_phone, provider: d.provider, eta: d.eta } : null;
  })(),
});

/** The live board: this environment's paid-and-later orders, oldest first, plus today's finished ones. */
export async function loadBoard(now = new Date()): Promise<{ orders: BoardOrder[]; doneToday: BoardOrder[]; attention: BoardOrder[] }> {
  const db = createAdminClient();
  const env = serverEnv().appEnv;
  const [active, done, flagged] = await Promise.all([
    db.from('orders').select(COLUMNS).eq('env', env).in('status', ACTIVE).order('paid_at', { ascending: true }),
    db
      .from('orders')
      .select(COLUMNS)
      .eq('env', env)
      .in('status', DONE)
      .gte('updated_at', lagosDateAt(now, '00:00').toISOString())
      .order('updated_at', { ascending: false }),
    // Needs-attention covers every status: a wrong-amount payment is on an unpaid order, a failed
    // refund on a cancelled one (spec §8.1: the flag stays until the owner resolves it).
    db.from('orders').select(COLUMNS).eq('env', env).not('attention', 'is', null).order('updated_at', { ascending: false }).limit(50),
  ]);
  if (active.error) throw new Error(`board: ${active.error.message}`);
  if (done.error) throw new Error(`board: ${done.error.message}`);
  if (flagged.error) throw new Error(`board: ${flagged.error.message}`);
  // Cancelled orders that never got paid (e.g. expired) don't belong on the board.
  return {
    orders: (active.data as Row[]).map(toBoardOrder),
    doneToday: (done.data as Row[]).filter((r) => r.paid_at).map(toBoardOrder),
    attention: (flagged.data as Row[]).map(toBoardOrder),
  };
}

export async function loadOrderDetail(id: string): Promise<OrderDetail | null> {
  const db = createAdminClient();
  const { data } = await db
    .from('orders')
    .select(`${COLUMNS}, customer_email, processing_fee_kobo, env, delivery_address, delivery_lat, delivery_lng, delivery_notes, order_events(to_status, created_at, actor), payments(id, kind, status, channel, paid_at, reference, refunds(amount_kobo, status, fault, created_at))`)
    .eq('id', id)
    .maybeSingle();
  if (!data || data.env !== serverEnv().appEnv) return null;
  const pay = data.payments.find((p) => p.kind === 'order') ?? null;
  return {
    ...toBoardOrder(data as unknown as Row),
    dropoff: data.delivery_address ? { address: data.delivery_address, lat: data.delivery_lat, lng: data.delivery_lng, notes: data.delivery_notes } : null,
    trackingUrl: currentDelivery(data as unknown as Row)?.tracking_url ?? null,
    email: data.customer_email,
    processingFeeKobo: Number(data.processing_fee_kobo),
    events: [...data.order_events]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((e) => ({ to: e.to_status as OrderStatus, at: e.created_at, actor: e.actor })),
    payment: pay ? { status: pay.status, channel: pay.channel, paidAt: pay.paid_at, reference: pay.reference } : null,
    refunds: data.payments.flatMap((p) =>
      p.refunds.map((r) => ({ amountKobo: Number(r.amount_kobo), status: r.status, fault: r.fault, createdAt: r.created_at })),
    ),
  };
}

/** One-tap move by the owner. A stale version (another device acted first) is a CONFLICT, never a crash (E33). */
export async function advanceOrder(
  id: string,
  to: OrderStatus,
  expectedVersion: number,
  ownerId: string,
  actor = `owner:${ownerId}`,
): Promise<{ ok: true; version: number } | { ok: false; error: 'CONFLICT' | 'INVALID' }> {
  const db = createAdminClient();
  const { data: o } = await db.from('orders').select('status, fulfillment, env').eq('id', id).maybeSingle();
  if (!o || o.env !== serverEnv().appEnv) return { ok: false, error: 'INVALID' };
  try {
    const r = await transitionOrder(db, {
      orderId: id,
      from: o.status,
      to,
      expectedVersion,
      actor,
      fulfillment: o.fulfillment,
    });
    // Own-rider deliveries: the owner's taps are the rider's progress.
    if (o.fulfillment === 'delivery' && (to === 'out_for_delivery' || to === 'delivered')) {
      const status = to === 'delivered' ? 'delivered' : 'picked_up';
      await db
        .from('deliveries')
        .update({ status, status_rank: to === 'delivered' ? 4 : 3, last_status_at: new Date().toISOString() })
        .eq('order_id', id)
        .eq('provider', 'manual')
        .not('status', 'in', '(failed,cancelled,delivered)');
    }
    return { ok: true, version: r.version };
  } catch (e) {
    if (e instanceof ConflictError) return { ok: false, error: 'CONFLICT' };
    if (e instanceof InvalidTransitionError) {
      // The order may have moved on another device, making this move look invalid from here.
      const { data: now } = await db.from('orders').select('version').eq('id', id).single();
      return { ok: false, error: now && now.version !== expectedVersion ? 'CONFLICT' : 'INVALID' };
    }
    throw e;
  }
}

/** Clear a Needs-attention flag, keeping an audit event (spec §8.1: attention is orthogonal to status). */
export async function resolveAttention(id: string, action: 'dismiss' | 'cook', ownerId: string): Promise<{ ok: boolean }> {
  const db = createAdminClient();
  const { data: o } = await db.from('orders').select('status, attention, env, fulfillment').eq('id', id).maybeSingle();
  if (!o || o.env !== serverEnv().appEnv || !o.attention) return { ok: false };
  if (action === 'cook' && o.attention !== 'late_payment') return { ok: false };
  const { data: cleared } = await db
    .from('orders')
    .update({ attention: null, attention_note: null })
    .eq('id', id)
    .eq('attention', o.attention)
    .select('id');
  if (!cleared?.length) return { ok: false };
  await db.from('order_events').insert({
    order_id: id,
    from_status: o.status,
    to_status: o.status,
    actor: `owner:${ownerId}`,
    data: { attention_resolved: o.attention, action },
  });
  // A late payment the owner chose to cook gets its rider now (E16: "normal flow plus booking").
  if (action === 'cook' && o.fulfillment === 'delivery') await enqueueBooking(id);
  return { ok: true };
}

/**
 * Cancel a paid order and refund by fault (FR-15, E35). The cancel is compare-and-set, so a stale
 * screen refunds nothing; a refund of 0 cancels without refunding.
 */
export async function cancelOrder(input: {
  orderId: string;
  expectedVersion: number;
  fault: RefundFault;
  amountKobo: number;
  reason: string;
  ownerId: string;
  /** Who cancelled, for the order history; defaults to the owner. */
  actor?: string;
},
  deps: { settings?: StoreSettings; providerFor?: (id: string) => DeliveryProvider | null } = {},
): Promise<{ ok: true } | { ok: false; error: 'CONFLICT' | 'INVALID' | 'NOTHING_TO_REFUND' | 'EXCEEDS_PAID' | 'NOT_PAID' }> {
  if (!FAULTS.includes(input.fault) || !Number.isInteger(input.amountKobo) || input.amountKobo < 0) return { ok: false, error: 'INVALID' };
  // Check the refund first: a cancel must never leave the customer without the refund they're owed.
  if (input.amountKobo > 0) {
    const check = await checkRefund(input.orderId, input.amountKobo);
    if (!check.ok) return check;
  }
  const moved = await advanceOrder(input.orderId, 'cancelled', input.expectedVersion, input.ownerId, input.actor);
  if (!moved.ok) return moved;
  // E30: a booked rider is cancelled with the company; its fee is the kitchen's.
  await cancelBookedDelivery(input.orderId, deps);
  if (input.amountKobo === 0) return { ok: true };
  const refund = await requestRefund({
    orderId: input.orderId,
    amountKobo: input.amountKobo,
    fault: input.fault,
    reason: input.reason,
    ownerId: input.ownerId,
    actor: input.actor,
  });
  if (!refund.ok) await flagRefundProblem(input.orderId);
  // Delivery top-ups go back too (review I5).
  await refundTopUps(input.orderId, { reason: input.reason, ownerId: input.ownerId, actor: input.actor });
  return refund.ok ? { ok: true } : refund;
}

const FAULTS: RefundFault[] = ['customer', 'kitchen', 'provider'];

async function flagRefundProblem(orderId: string) {
  await createAdminClient()
    .from('orders')
    .update({ attention: 'refund_failed', attention_note: 'The order was cancelled but the refund was not recorded. Refund it from the order.' })
    .eq('id', orderId);
}

/** Refund an order that is already cancelled (e.g. after a refund failed or was skipped). */
export async function refundOrder(input: { orderId: string; fault: RefundFault; amountKobo: number; reason: string; ownerId: string }) {
  if (!FAULTS.includes(input.fault)) return { ok: false as const, error: 'INVALID' as const };
  const { data: o } = await createAdminClient().from('orders').select('status, env, attention').eq('id', input.orderId).maybeSingle();
  if (!o || o.env !== serverEnv().appEnv || o.status !== 'cancelled') return { ok: false as const, error: 'INVALID' as const };
  const r = await requestRefund(input);
  if (r.ok && o.attention === 'refund_failed') {
    await createAdminClient().from('orders').update({ attention: null, attention_note: null }).eq('id', input.orderId);
  }
  return r;
}
