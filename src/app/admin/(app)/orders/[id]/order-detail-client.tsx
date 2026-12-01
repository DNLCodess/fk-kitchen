'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { OrderDetailView } from '@/components/admin/order-detail';
import type { OrderDetail } from '@/server/admin/orders';
import { advanceAction, resolveAttentionAction } from '../actions';

export function OrderDetailClient({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <>
      {notice && (
        <p role="status" className="mb-4 rounded-2xl bg-[var(--warn-tint)] px-4 py-3 text-[17px] text-[#4A2E00]">
          {notice}
        </p>
      )}
      <OrderDetailView
        order={order}
        busy={pending}
        onResolve={(action) =>
          start(async () => {
            const r = await resolveAttentionAction(order.id, action);
            if (!r.ok && 'error' in r) return router.push(`/admin/login?next=/admin/orders/${order.id}`);
            setNotice(r.ok ? null : 'This was already handled on another device. Refreshed.');
            router.refresh();
          })
        }
        onAdvance={(to, version) =>
          start(async () => {
            const r = await advanceAction(order.id, to, version);
            if (!r.ok) {
              if (r.error === 'UNAUTHORIZED') return router.push(`/admin/login?next=/admin/orders/${order.id}`);
              setNotice(r.error === 'CONFLICT' ? 'This order was updated on another device. Refreshed.' : "That step isn't possible for this order any more.");
            } else setNotice(null);
            router.refresh();
          })
        }
      />
    </>
  );
}
