'use client';

import Link from 'next/link';
import { FulfillmentToggle } from '@/components/home/delivery-pickup-switch';
import { MenuPhoto } from '@/components/menu/menu-photo';
import { QtyStepper } from '@/components/menu/qty-stepper';
import { cartLines, cartSubtotal } from '@/lib/cart';
import { formatNaira } from '@/lib/money';
import type { MenuItem } from '@/server/catalog/types';
import { useCart } from './cart-provider';
import { EmptyCart } from './empty-cart';

/** Cart contents (used inside the bottom sheet). Sold-out lines are flagged and not priced. */
export function CartPanel({ menu, onBrowse }: { menu: MenuItem[]; onBrowse: () => void }) {
  const { cart, setQuantity, clear, maxQtyPerItem } = useCart();
  const byId = new Map(menu.map((m) => [m.id, m]));
  const { orderable, unavailable } = cartLines(cart, menu);

  if (orderable.length === 0 && unavailable.length === 0) return <EmptyCart onBrowse={onBrowse} />;

  return (
    <div className="px-4 pb-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[22px]">Your cart</h2>
        <button type="button" onClick={clear} aria-label="Clear cart" className="h-10 px-2 text-sm text-ink-2">
          Clear
        </button>
      </div>
      <FulfillmentToggle tone="light" className="mb-3" />
      <ul>
        {orderable.map(({ id, quantity }) => {
          const m = byId.get(id)!;
          return (
            <li key={id} className="flex items-center gap-4 border-b border-line py-3">
              <MenuPhoto src={m.imagePath} alt={m.name} sizes="56px" className="h-14 w-14 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{m.name}</p>
                <p className="text-[13px] text-ink-2">{formatNaira(m.priceKobo)} each</p>
              </div>
              <QtyStepper name={m.name} quantity={quantity} max={maxQtyPerItem} onChange={(q) => setQuantity(id, q)} />
            </li>
          );
        })}
        {unavailable.map(({ id }) => {
          const m = byId.get(id)!;
          return (
            <li key={id} className="flex items-center gap-4 border-b border-line py-3">
              <MenuPhoto src={m.imagePath} alt={m.name} sizes="56px" className="h-14 w-14 shrink-0 rounded-xl opacity-50" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{m.name}</p>
                <span className="inline-flex rounded-full bg-[var(--warn-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--warn-text)]">
                  Sold out today
                </span>
              </div>
              <button
                type="button"
                onClick={() => setQuantity(id, 0)}
                aria-label={`Remove ${m.name}`}
                className="h-10 shrink-0 rounded-xl border-[1.5px] border-line px-3 text-sm font-semibold text-ink"
              >
                Remove
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex justify-between text-[15px]">
        <span>Subtotal</span>
        <b>{formatNaira(cartSubtotal(cart, menu))}</b>
      </div>
      <p className="mt-1 mb-3.5 text-[12.5px] text-ink-2">
        {unavailable.length > 0
          ? 'Sold-out items are not included. Remove them to continue.'
          : cart.fulfillment === 'delivery'
            ? 'Delivery fee comes from your address at checkout.'
            : 'Pickup at Old Ife Road. No delivery fee.'}
      </p>
      {orderable.length > 0 && unavailable.length === 0 ? (
        <Link href="/checkout" className="flex h-12 items-center justify-center rounded-xl bg-forest text-[15px] font-semibold whitespace-nowrap text-white">
          Go to checkout
        </Link>
      ) : (
        <button type="button" disabled className="h-12 w-full rounded-xl border border-line bg-soft text-[15px] font-semibold text-ink-2">
          Go to checkout
        </button>
      )}
    </div>
  );
}
