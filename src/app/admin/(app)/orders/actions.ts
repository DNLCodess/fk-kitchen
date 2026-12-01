'use server';

import { withOwner } from '@/server/auth/owner';
import { advanceOrder, loadBoard, resolveAttention } from '@/server/admin/orders';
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
