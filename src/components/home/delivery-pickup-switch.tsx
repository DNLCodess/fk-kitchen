'use client';

import { useRef, type KeyboardEvent } from 'react';
import { useCart } from '@/components/cart/cart-provider';
import type { Fulfillment } from '@/lib/cart';

const OPTIONS: Array<{ value: Fulfillment; label: string }> = [
  { value: 'delivery', label: 'Delivery' },
  { value: 'pickup', label: 'Pickup' },
];

/** Delivery / Pickup segmented control bound to the cart. `tone` matches the background it sits on. */
export function FulfillmentToggle({ tone = 'dark', className = '' }: { tone?: 'dark' | 'light'; className?: string }) {
  const { cart, setMode, fulfillmentOptions } = useCart();
  const options = OPTIONS.filter((o) => fulfillmentOptions.includes(o.value));
  const track = tone === 'dark' ? 'bg-white/10' : 'bg-soft';
  const idle = tone === 'dark' ? 'text-[var(--on-forest)]' : 'text-ink-2';
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  if (options.length === 1) {
    return (
      <div className={`flex h-12 items-center justify-center rounded-xl p-1 text-sm font-semibold ${track} ${tone === 'dark' ? 'text-white' : 'text-ink'} ${className}`}>
        {options[0].label}
      </div>
    );
  }

  // Radio-group keyboard pattern: arrows move and select, only the checked option is a tab stop.
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + options.length) % options.length;
    setMode(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-label="Delivery or pickup" className={`grid grid-cols-2 rounded-xl p-1 ${track} ${className}`}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={cart.fulfillment === o.value}
          tabIndex={cart.fulfillment === o.value ? 0 : -1}
          onKeyDown={(e) => onKeyDown(e, i)}
          onClick={() => setMode(o.value)}
          className={`h-10 rounded-[9px] text-sm font-semibold transition-colors ${
            cart.fulfillment === o.value ? 'bg-white text-forest-ink shadow-sm' : idle
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function DeliveryPickupSwitch({ kitchenAddress, prepMinutes }: { kitchenAddress: string; prepMinutes: number }) {
  const { cart } = useCart();
  const mode = cart.fulfillment;
  const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(kitchenAddress)}`;

  return (
    <div className="max-w-md">
      <FulfillmentToggle className="mb-2.5" />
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
            className="row-span-2 flex h-10 items-center rounded-[10px] bg-gold px-3 whitespace-nowrap text-[13px] font-semibold text-forest-ink"
          >
            Directions
          </a>
          <span className="text-[12.5px] text-ink-2">Ready about {prepMinutes} min after you pay</span>
        </div>
      )}
    </div>
  );
}
