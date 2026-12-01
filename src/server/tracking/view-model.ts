import type { Totals } from '@/lib/paystack-fee';
import type { NormalizedStatus } from '@/server/delivery/types';
import type { OrderStatus } from '@/server/orders/state-machine';

export type PaymentState = 'awaiting' | 'pending_bank' | 'paid' | 'failed' | 'expired';

/** What the customer may see. Deliberately no name, phone or address: the link alone is the key. */
export type TrackingView = {
  ref: string;
  status: OrderStatus;
  paymentState: PaymentState;
  fulfillment: 'pickup' | 'delivery';
  createdAt: string;
  paidAt: string | null;
  items: { name: string; qty: number; lineTotalKobo: number }[];
  breakdown: Totals;
  timeline: { status: OrderStatus; at: string }[];
  kitchenPhone: string;
  authorizationUrl: string | null;
  /** The rider's progress (spec §9.1 `delivery`); no customer address, the link alone is the key. */
  delivery: { status: NormalizedStatus; rider: { name: string; phone: string } | null; trackingUrl: string | null } | null;
  /** The customer must choose after a delivery price change (§11.4). */
  actionRequired: { kind: 'delivery_price_changed' | 'redelivery'; fromKobo: number; toKobo: number; topUpKobo: number; refundKobo: number; /** False once the food has left with a rider (re-delivery). */ pickupAllowed: boolean } | null;
};

/** Customer-facing payment state from the order status and its payment's status. */
export function paymentState(order: OrderStatus, payment: string | null): PaymentState {
  if (order === 'expired') return 'expired';
  if (order !== 'pending_payment') return 'paid';
  if (payment === 'pending') return 'pending_bank';
  if (payment === 'failed') return 'failed';
  return 'awaiting';
}
