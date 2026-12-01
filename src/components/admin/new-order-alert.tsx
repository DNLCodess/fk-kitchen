'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Leaf } from '@/components/brand/leaf';
import type { BoardOrder } from '@/server/admin/orders';
import { playChime } from './chime';

const ACK_KEY = 'fk-acked-orders';
const REPEAT_MS = 4000;

function readAcked(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(ACK_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}
function saveAcked(ids: Set<string>) {
  try {
    localStorage.setItem(ACK_KEY, JSON.stringify([...ids].slice(-200)));
  } catch {}
}

/**
 * Full-screen, loud, repeating alert for the newest unacknowledged paid order (FR-24, FR-33a).
 * Acknowledged ids are remembered on the device, so a reload doesn't ring them again.
 */
export function NewOrderAlert({ orders, play = playChime }: { orders: BoardOrder[]; play?: () => void }) {
  const [acked, setAcked] = useState<Set<string>>(() => readAcked());
  const unacked = useMemo(() => orders.filter((o) => o.status === 'paid' && !acked.has(o.id)), [orders, acked]);
  const current = unacked.at(-1) ?? null;

  useEffect(() => {
    if (!current) return;
    play();
    const id = setInterval(play, REPEAT_MS);
    const title = document.title;
    let flip = false;
    const flash = setInterval(() => {
      flip = !flip;
      document.title = flip ? `🔔 New order ${current.ref}` : title;
    }, 1000);
    return () => {
      clearInterval(id);
      clearInterval(flash);
      document.title = title;
    };
  }, [current, play]);

  if (!current) return null;
  const ack = () => {
    const next = new Set(acked);
    for (const o of unacked) next.add(o.id);
    saveAcked(next);
    setAcked(next);
  };
  return (
    <div role="alertdialog" aria-modal="true" aria-label={`New order ${current.ref}`} className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[var(--forest-ink)] px-6 text-center text-white">
      <Leaf variant="real" size={96} />
      <p className="mt-6 text-[20px] text-[var(--on-forest)]">New order{unacked.length > 1 ? ` (${unacked.length})` : ''}</p>
      <p className="mt-1 font-[family-name:var(--font-display)] text-[44px] font-extrabold">{current.ref}</p>
      <p className="mt-2 text-[20px]">{current.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</p>
      <div className="mt-8 flex w-full max-w-sm flex-col gap-3">
        <Link href={`/admin/orders/${current.id}`} onClick={ack} className="flex h-16 items-center justify-center rounded-2xl bg-gold text-[19px] font-semibold text-forest-ink">
          Open order
        </Link>
        <button type="button" onClick={ack} className="h-14 rounded-2xl border-[1.5px] border-white/40 text-[17px] font-semibold">
          Got it
        </button>
      </div>
    </div>
  );
}
