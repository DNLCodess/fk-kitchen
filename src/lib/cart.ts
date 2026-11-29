import type { Kobo } from '@/lib/money';

export type Fulfillment = 'delivery' | 'pickup';
export type Cart = { lines: Record<string, number>; fulfillment: Fulfillment };

export const EMPTY_CART: Cart = Object.freeze({ lines: {}, fulfillment: 'delivery' }) as Cart;
export const DEFAULT_MAX_QTY = 20;

export function setQty(cart: Cart, id: string, qty: number): Cart {
  const lines = { ...cart.lines };
  if (qty <= 0) delete lines[id];
  else lines[id] = Math.floor(qty);
  return { ...cart, lines };
}

export function addItem(cart: Cart, id: string, maxQty = DEFAULT_MAX_QTY): Cart {
  return setQty(cart, id, Math.min((cart.lines[id] ?? 0) + 1, maxQty));
}

export function setFulfillment(cart: Cart, fulfillment: Fulfillment): Cart {
  return { ...cart, fulfillment };
}

export function cartCount(cart: Cart): number {
  return Object.values(cart.lines).reduce((s, q) => s + q, 0);
}

/** Display-only subtotal. The server re-prices everything at checkout. */
export function cartSubtotal(cart: Cart, menu: ReadonlyArray<{ id: string; priceKobo: Kobo }>): Kobo {
  const price = new Map(menu.map((m) => [m.id, m.priceKobo]));
  return Object.entries(cart.lines).reduce((s, [id, q]) => s + (price.get(id) ?? 0) * q, 0);
}

/** Parse a stored cart, dropping anything malformed. */
export function parseCart(raw: string | null): Cart {
  if (!raw) return EMPTY_CART;
  try {
    const v = JSON.parse(raw) as Partial<Cart>;
    if (v.fulfillment !== 'delivery' && v.fulfillment !== 'pickup') return EMPTY_CART;
    const lines: Record<string, number> = {};
    for (const [id, q] of Object.entries(v.lines ?? {})) {
      if (typeof q === 'number' && Number.isInteger(q) && q > 0) lines[id] = q;
    }
    return { lines, fulfillment: v.fulfillment };
  } catch {
    return EMPTY_CART;
  }
}
