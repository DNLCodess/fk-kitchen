'use client';

import { useCart } from '@/components/cart/cart-provider';
import type { Fulfillment } from '@/lib/cart';

const OPTIONS: Array<{ value: Fulfillment; label: string }> = [
  { value: 'delivery', label: 'Delivery' },
  { value: 'pickup', label: 'Pickup' },
];

export function DeliveryPickupSwitch({ kitchenAddress, prepMinutes }: { kitchenAddress: string; prepMinutes: number }) {
  const { cart, setMode } = useCart();
  const mode = cart.fulfillment;
  const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(kitchenAddress)}`;

  return (
    <div className="max-w-md">
      <div role="radiogroup" aria-label="Delivery or pickup" className="mb-2.5 grid grid-cols-2 rounded-xl bg-white/10 p-1">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={mode === o.value}
            onClick={() => setMode(o.value)}
            className={`h-10 rounded-[9px] text-sm font-semibold transition-colors ${
              mode === o.value ? 'bg-white text-forest-ink shadow-sm' : 'text-[var(--on-forest)]'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      {mode === 'delivery' ? (
        <form className="flex items-center rounded-[14px] bg-white py-1.5 pr-1.5 pl-3.5" action="/checkout">
          <label htmlFor="hero-address" className="sr-only">
            Your delivery address
          </label>
          <input
            id="hero-address"
            name="address"
            autoComplete="street-address"
            placeholder="Enter your delivery address"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-ink placeholder:text-ink-3 focus:outline-none"
          />
          <button type="submit" className="h-10 shrink-0 rounded-[10px] bg-gold px-4 text-sm font-semibold text-forest-ink">
            Find
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 rounded-[14px] bg-white px-3.5 py-3 text-ink">
          <b className="text-sm leading-snug">{kitchenAddress}</b>
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className="row-span-2 flex h-10 items-center rounded-[10px] bg-gold px-3 text-[13px] font-semibold text-forest-ink"
          >
            Directions
          </a>
          <span className="text-[12.5px] text-ink-2">Ready about {prepMinutes} min after you pay</span>
        </div>
      )}
    </div>
  );
}
