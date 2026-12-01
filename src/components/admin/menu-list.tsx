'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatNaira } from '@/lib/money';
import type { MenuItem } from '@/server/catalog/types';

/** One switch per item for sold out; sold-out items stay visible on the site (mockup screens-5). */
export function MenuList({ items, setSoldOut }: { items: MenuItem[]; setSoldOut: (id: string, soldOut: boolean) => Promise<{ ok: boolean }> }) {
  const [available, setAvailable] = useState(() => Object.fromEntries(items.map((i) => [i.id, i.isAvailable])));
  return (
    <ul className="divide-y divide-line">
      {items.map((i) => (
        <li key={i.id} className="flex items-center gap-4 py-4">
          <Link href={`/admin/menu/${i.id}`} className="min-w-0 flex-1">
            <b className="block text-[18px]">
              {i.name}
              {i.isFeatured ? ' · Best seller' : ''}
            </b>
            <span className="text-[16px] text-[var(--owner-ink-2)]">
              {formatNaira(i.priceKobo)} · {available[i.id] ? 'On the menu' : 'Sold out today'}
            </span>
          </Link>
          <button
            type="button"
            role="switch"
            aria-checked={available[i.id]}
            aria-label={`${i.name} available`}
            onClick={async () => {
              const on = !available[i.id];
              setAvailable((a) => ({ ...a, [i.id]: on }));
              const r = await setSoldOut(i.id, !on);
              if (!r.ok) setAvailable((a) => ({ ...a, [i.id]: !on }));
            }}
            className="flex h-12 w-[76px] shrink-0 items-center justify-center"
          >
            <span className={`relative h-9 w-16 rounded-full transition-colors ${available[i.id] ? 'bg-forest' : 'bg-[#C5CCC8]'}`}>
              <span className={`absolute top-1 h-7 w-7 rounded-full bg-white transition-all ${available[i.id] ? 'left-8' : 'left-1'}`} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
