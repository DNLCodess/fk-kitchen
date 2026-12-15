import type { OrderStatus } from '@/server/orders/state-machine';

/** Plain words for the owner (no system jargon). */
export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: 'Order placed',
  expired: 'Not paid in time',
  paid: 'Paid',
  preparing: 'Packing',
  ready: 'Ready',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  picked_up: 'Picked up',
  cancelled: 'Cancelled',
};

export const ATTENTION_LABEL: Record<string, string> = {
  late_payment: 'Paid after it expired',
  amount_mismatch: 'Payment amount is wrong',
  possible_duplicate: 'Possible duplicate order',
  delivery_booking_failed: 'Rider booking failed',
  delivery_price_changed: 'Delivery price changed',
  delivery_failed: 'Delivery failed',
  rider_cancelled: 'Rider cancelled',
  dispute: 'Customer disputed the payment',
  refund_failed: 'Refund failed',
  delivery_stale: 'No rider update',
};

export const timeOf = (iso: string) =>
  new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(new Date(iso));
