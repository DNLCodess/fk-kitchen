'use server';

import { withOwner } from '@/server/auth/owner';
import { advanceOrder, cancelOrder, loadBoard, refundOrder, resolveAttention } from '@/server/admin/orders';
import type { RefundFault } from '@/server/payments/refund-amount';
import { ownerSwitchToPickup, redeliver, sendDeliveryLink } from '@/server/admin/delivery';
import { setAcceptingOrders } from '@/server/admin/settings';
import { retryDelivery } from '@/server/delivery/booking';
import { kickJobs } from '@/server/jobs/kick';
import type { OrderStatus } from '@/server/orders/state-machine';

export const advanceAction = withOwner(async (owner, id: string, to: OrderStatus, expectedVersion: number) =>
  advanceOrder(id, to, expectedVersion, owner.userId),
);

export const resolveAttentionAction = withOwner(async (owner, id: string, action: 'dismiss' | 'cook') =>
  resolveAttention(id, action, owner.userId),
);

export const boardAction = withOwner(async () => ({ ok: true as const, ...(await loadBoard()) }));

export const setAcceptingAction = withOwner(async (_owner, on: boolean) => setAcceptingOrders(on));

export const cancelAction = withOwner(
  async (owner, id: string, expectedVersion: number, fault: RefundFault, amountKobo: number, reason: string) =>
    cancelOrder({ orderId: id, expectedVersion, fault, amountKobo, reason, ownerId: owner.userId }),
);

export const refundAction = withOwner(async (owner, id: string, fault: RefundFault, amountKobo: number, reason: string) =>
  refundOrder({ orderId: id, fault, amountKobo, reason, ownerId: owner.userId }),
);

/** Delivery exceptions (FR-20, spec §9.4 retryDelivery). */
export const retryDeliveryAction = withOwner(async (owner, id: string, mode: 'provider' | 'manual') => {
  const r = await retryDelivery(id, owner.userId, mode);
  if (r.ok && mode === 'provider') kickJobs();
  return r;
});

export const switchToPickupAction = withOwner(async (owner, id: string) => ownerSwitchToPickup(id, owner.userId));

export const sendDeliveryLinkAction = withOwner(async (_owner, id: string) => sendDeliveryLink(id));

export const redeliverAction = withOwner(async (owner, id: string) => redeliver(id, owner.userId));
