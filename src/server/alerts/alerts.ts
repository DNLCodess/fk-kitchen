import 'server-only';
import { serverEnv } from '@/lib/env';
import { enqueueJob } from '@/server/jobs/queue';
import { ResendSender } from './resend';
import type { AlertSender } from './sender';

export type AlertKind =
  | 'amount_mismatch'
  | 'dispute'
  | 'dead_job'
  | 'refund_failed'
  | 'delivery_down'
  | 'delivery_booking_failed'
  | 'delivery_price_changed'
  | 'delivery_failed'
  | 'rider_cancelled'
  | 'delivery_stale';
type Details = { ref?: string; detail: string };

/** Queue an owner alert email, once per (kind, id) however often it is raised (NFR-O1). */
export async function raiseAlert(kind: AlertKind, id: string | number, details: Details): Promise<void> {
  await enqueueJob('send_alert', { kind, id: String(id), ...details }, { dedupeKey: `alert:${kind}:${id}` });
}

const SUBJECT: Record<AlertKind, (d: Details) => string> = {
  amount_mismatch: (d) => `Payment amount is wrong on ${d.ref ?? 'an order'}`,
  dispute: (d) => `Customer disputed the payment for ${d.ref ?? 'an order'}`,
  refund_failed: (d) => `A refund failed${d.ref ? ` for ${d.ref}` : ''}`,
  dead_job: () => 'A background task stopped retrying',
  delivery_down: () => 'Delivery prices are failing (consider your own rider)',
  delivery_booking_failed: (d) => `Couldn't book a rider${d.ref ? ` for ${d.ref}` : ''}`,
  delivery_price_changed: (d) => `Delivery price changed${d.ref ? ` for ${d.ref}` : ''}: the customer must choose`,
  delivery_failed: (d) => `Delivery failed${d.ref ? ` for ${d.ref}` : ''}`,
  rider_cancelled: (d) => `The rider cancelled${d.ref ? ` on ${d.ref}` : ''}`,
  delivery_stale: (d) => `No rider update for 15 minutes${d.ref ? ` on ${d.ref}` : ''}`,
};

function sender(): AlertSender {
  const cfg = serverEnv().alerts;
  if (cfg) return new ResendSender(cfg);
  return { send: async (m) => console.warn(`[alert] ${m.subject}\n${m.text}`) }; // local: log only
}

/** Job handler for send_alert. */
export async function sendAlert(payload: Record<string, unknown>, s: AlertSender = sender()): Promise<void> {
  const kind = payload.kind as AlertKind;
  const details = { ref: payload.ref as string | undefined, detail: String(payload.detail ?? '') };
  await s.send({
    subject: `FK Kitchen: ${SUBJECT[kind](details)}`,
    text: `${details.detail}\n\nOpen the kitchen dashboard to check it: ${serverEnv().siteUrl}/admin/orders`,
    key: `alert:${kind}:${payload.id}`,
  });
}
