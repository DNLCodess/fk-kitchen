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

type MenuRef = { id: string; priceKobo: Kobo; isAvailable?: boolean };
type Line = { id: string; quantity: number };

/** Split the cart against the live menu: orderable lines, sold-out lines; removed items are dropped. */
export function cartLines(cart: Cart, menu: ReadonlyArray<MenuRef>): { orderable: Line[]; unavailable: Line[] } {
  const byId = new Map(menu.map((m) => [m.id, m]));
  const orderable: Line[] = [];
  const unavailable: Line[] = [];
  for (const [id, quantity] of Object.entries(cart.lines)) {
    const m = byId.get(id);
    if (!m) continue;
    (m.isAvailable === false ? unavailable : orderable).push({ id, quantity });
  }
  return { orderable, unavailable };
}

/** Number of items that can actually be ordered (all lines when no menu is given). */
export function cartCount(cart: Cart, menu?: ReadonlyArray<MenuRef>): number {
  const lines = menu ? cartLines(cart, menu).orderable.map((l) => l.quantity) : Object.values(cart.lines);
  return lines.reduce((s, q) => s + q, 0);
}

/** Display-only subtotal of orderable items. The server re-prices everything at checkout. */
export function cartSubtotal(cart: Cart, menu: ReadonlyArray<MenuRef>): Kobo {
  const price = new Map(menu.map((m) => [m.id, m.priceKobo]));
  return cartLines(cart, menu).orderable.reduce((s, l) => s + (price.get(l.id) ?? 0) * l.quantity, 0);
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
