'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { CancelRefundForm } from '@/components/admin/cancel-refund-form';
import { cancelAction, refundAction } from '../../actions';

const MESSAGES: Record<string, string> = {
  CONFLICT: 'This order was updated on another device. Go back and check it before cancelling.',
  INVALID: 'This order can no longer be changed this way. Go back and check it.',
  EXCEEDS_PAID: 'That is more than is left to refund on this order.',
  NOT_PAID: "The order is cancelled, but there's no successful payment to refund.",
  NOTHING_TO_REFUND: 'Nothing left to refund.',
};

export function CancelClient({ order, mode = 'cancel' }: { order: Parameters<typeof CancelRefundForm>[0]['order']; mode?: 'cancel' | 'refund' }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      {error && (
        <p role="alert" className="mb-4 rounded-2xl bg-[var(--danger-tint)] px-4 py-3 text-[17px] text-[var(--danger)]">
          {error}
        </p>
      )}
      <CancelRefundForm
        order={order}
        mode={mode}
        busy={pending}
        onSubmit={(s) =>
          start(async () => {
            const r =
              mode === 'refund'
                ? await refundAction(order.id, s.fault, s.amountKobo, s.reason)
                : await cancelAction(order.id, order.version, s.fault, s.amountKobo, s.reason);
            if (r.ok) return router.push(`/admin/orders/${order.id}`);
            if (r.error === 'UNAUTHORIZED') return router.push(`/admin/login?next=/admin/orders/${order.id}/cancel`);
            setError(MESSAGES[r.error] ?? 'Something went wrong. Try again.');
          })
        }
      />
    </>
  );
}
