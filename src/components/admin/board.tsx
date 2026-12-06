'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { OrderStatus } from '@/server/orders/state-machine';
import { nextAction } from '@/server/admin/next-action';
import { ATTENTION_LABEL } from './labels';
import { OwnerFeed, useOwnerFeed } from './owner-feed';
import { ShiftBar } from './shift';
import { OrderCard } from './order-card';
import type { BoardData, BoardFeed } from './use-board';

type AdvanceResult = { ok: true; version: number } | { ok: false; error: 'CONFLICT' | 'INVALID' | 'UNAUTHORIZED' };
export type BoardDeps = BoardFeed & {
  advance: (id: string, to: OrderStatus, version: number) => Promise<AdvanceResult>;
  setAccepting: (on: boolean) => Promise<{ ok: boolean }>;
  /** Alert sound; defaults to the generated chime. */
  play?: () => void;
};

const BASE_COLUMNS: { status: OrderStatus; label: string; empty: string }[] = [
  { status: 'paid', label: 'New', empty: 'No new orders. New paid orders appear here.' },
  { status: 'preparing', label: 'Packing', empty: 'Nothing being packed.' },
  { status: 'ready', label: 'Ready', empty: 'Nothing waiting for pickup or a rider.' },
];
const ROAD = { status: 'out_for_delivery' as OrderStatus, label: 'On the road', empty: 'No orders out for delivery.' };

type BoardProps = {
  initial: BoardData;
  accepting: boolean;
  deps: BoardDeps;
  /** Rendered over the board (e.g. sign-in when the session expires) without unmounting it. */
  overlay?: (props: { signedOut: boolean; refresh: () => Promise<void> }) => React.ReactNode;
  /** First failing line of the system check, if any (§15). */
  healthIssue?: string | null;
  /** Show the "On the road" column (phase 3 D6: only when delivery is on, or orders are out). */
  deliveryEnabled?: boolean;
};

/** The board reads the owner layout's live feed; outside it (tests, previews) it brings its own. */
export function Board(props: BoardProps) {
  const feed = useOwnerFeed();
  if (feed) return <BoardView {...props} />;
  return (
    <OwnerFeed feed={props.deps} initial={props.initial} play={props.deps.play} overlay={props.overlay}>
      <BoardView {...props} />
    </OwnerFeed>
  );
}

function BoardView({ initial, accepting: initialAccepting, deps, healthIssue = null, deliveryEnabled = false }: BoardProps) {
  const feed = useOwnerFeed()!;
  const { connection, refresh, setSignedOut } = feed;
  // Until the layout's feed has fetched once, show what the server rendered.
  const data = feed.loaded ? feed.data : initial;
  const [tab, setTab] = useState<OrderStatus>('paid');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(initialAccepting);
  const attention = data.attention;
  const COLUMNS = deliveryEnabled || data.orders.some((x) => x.status === 'out_for_delivery') ? [...BASE_COLUMNS, ROAD] : BASE_COLUMNS;

  const advance = async (o: { id: string; status: OrderStatus; fulfillment: 'pickup' | 'delivery'; version: number; delivery: { provider: string } | null }) => {
    const { id, version } = o;
    const next = nextAction(o);
    if (!next) return;
    setBusyId(id);
    const r = await deps.advance(id, next.to, version);
    setBusyId(null);
    if (!r.ok) {
      if (r.error === 'UNAUTHORIZED') return setSignedOut(true);
      setNotice(r.error === 'CONFLICT' ? 'This order was updated on another device. Refreshed.' : "That step isn't possible for this order any more.");
    } else setNotice(null);
    await refresh();
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-soft)]">
      <div className="flex items-center gap-3 border-b border-line bg-white px-4 py-3">
        <h1 className="text-[22px]">Orders</h1>
        <span className="ml-auto flex items-center gap-2 text-[15px] font-semibold" aria-live="polite">
          <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${connection === 'live' ? 'bg-[var(--ok)]' : 'bg-[var(--gold-deep)]'}`} />
          {connection === 'live' ? 'Live' : connection === 'offline' ? 'Offline' : 'Reconnecting…'}
        </span>
      </div>

      <div className="flex items-center justify-between border-b border-line bg-white px-4 py-3">
        <span className="text-[17px] font-semibold">{accepting ? 'Taking orders' : 'Not taking orders'}</span>
        <button
          type="button"
          role="switch"
          aria-checked={accepting}
          aria-label="Taking orders"
          onClick={async () => {
            const next = !accepting;
            setAccepting(next);
            const r = await deps.setAccepting(next);
            if (!r.ok) setAccepting(!next);
          }}
          className="flex h-12 w-[76px] shrink-0 items-center justify-center"
        >
          <span className={`relative h-9 w-16 rounded-full transition-colors ${accepting ? 'bg-forest' : 'bg-[#C5CCC8]'}`}>
            <span className={`absolute top-1 h-7 w-7 rounded-full bg-white transition-all ${accepting ? 'left-8' : 'left-1'}`} />
          </span>
        </button>
      </div>

      {healthIssue && (
        <Link href="/admin/today" className="mx-3 mt-3 block rounded-2xl bg-[var(--danger-tint)] px-4 py-3 text-[16.5px] font-semibold text-[var(--danger)]">
          {healthIssue}
        </Link>
      )}
      <ShiftBar />

      {notice && (
        <p role="status" className="mx-3 mt-3 rounded-2xl bg-[var(--warn-tint)] px-4 py-3 text-[16.5px] text-[#4A2E00]">
          {notice}
        </p>
      )}

      {attention.length > 0 && (
        <section aria-label="Needs your attention" className="mx-3 mt-3 space-y-2 rounded-2xl border-[1.5px] border-[#E9C98A] bg-[var(--warn-tint)] p-4 text-[#4A2E00]">
          <h2 className="text-[18px]">Needs your attention</h2>
          {attention.map((o) => (
            <Link key={o.id} href={`/admin/orders/${o.id}`} className="block rounded-xl bg-white/70 p-3 text-[16.5px]">
              <b className="block">
                {o.ref}: {ATTENTION_LABEL[o.attention!] ?? 'Check this order'}
              </b>
              {o.attentionNote}
            </Link>
          ))}
        </section>
      )}

      <div role="tablist" aria-label="Order status" className="flex gap-2 overflow-x-auto px-3 pt-3 pb-2 lg:hidden">
        {COLUMNS.map((c) => {
          const n = data.orders.filter((o) => o.status === c.status).length;
          return (
            <button
              key={c.status}
              type="button"
              role="tab"
              aria-selected={tab === c.status}
              onClick={() => setTab(c.status)}
              className={`h-12 shrink-0 rounded-full border-[1.5px] px-4 text-[16px] font-semibold ${tab === c.status ? 'border-forest bg-forest text-white' : 'border-line bg-white text-[var(--owner-ink-2)]'}`}
            >
              {c.label} <b>{n}</b>
            </button>
          );
        })}
      </div>

      <div className={`grid gap-3 px-3 pb-4 lg:pt-3 ${COLUMNS.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {COLUMNS.map((c) => {
          const items = data.orders.filter((o) => o.status === c.status);
          return (
            <section key={c.status} aria-label={c.label} className={`space-y-3 ${tab === c.status ? '' : 'hidden lg:block'}`}>
              <h2 className="hidden text-[18px] lg:block">
                {c.label} ({items.length})
              </h2>
              {items.length === 0 && <p className="rounded-2xl bg-white p-4 text-[16.5px] text-[var(--owner-ink-2)]">{c.empty}</p>}
              {items.map((o) => (
                <OrderCard key={o.id} order={o} isNew={c.status === 'paid'} busy={busyId === o.id} onAdvance={() => advance(o)} />
              ))}
            </section>
          );
        })}
      </div>

      {data.doneToday.length > 0 && (
        <details className="mx-3 mb-4 rounded-2xl bg-white p-4">
          <summary className="cursor-pointer text-[17px] font-semibold">Done today ({data.doneToday.length})</summary>
          <ul className="mt-2 space-y-1 text-[16.5px]">
            {data.doneToday.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/orders/${o.id}`} className="underline">
                  {o.ref}
                </Link>{' '}
                · {o.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
