'use server';

import { withOwner } from '@/server/auth/owner';
import { advanceOrder, cancelOrder, loadBoard, refundOrder, resolveAttention } from '@/server/admin/orders';
import type { RefundFault } from '@/server/payments/refund-amount';
import { setAcceptingOrders } from '@/server/admin/settings';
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
