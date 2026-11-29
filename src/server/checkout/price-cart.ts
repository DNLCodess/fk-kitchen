import type { Kobo } from '@/lib/money';
import type { MenuItem } from '@/server/catalog/types';

export type CartLineInput = { itemId: string; quantity: number };
export type PricedLine = {
  itemId: string;
  name: string;
  unitPriceKobo: Kobo;
  quantity: number;
  lineTotalKobo: Kobo;
};
export type PriceCartResult =
  | { ok: true; lines: PricedLine[]; subtotalKobo: Kobo }
  | { ok: false; error: 'INVALID_CART' }
  | { ok: false; error: 'ITEM_UNAVAILABLE'; itemIds: string[] }
  | { ok: false; error: 'LIMIT_EXCEEDED'; limit: 'per_item' | 'per_order' };

/** Server-side pricing. The client only ever sends ids and quantities. */
export function priceCart(
  input: CartLineInput[],
  menu: MenuItem[],
  limits: { maxQtyPerItem: number; maxItemsPerOrder: number },
): PriceCartResult {
  if (input.length === 0) return { ok: false, error: 'INVALID_CART' };

  const merged = new Map<string, number>();
  for (const { itemId, quantity } of input) {
    if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, error: 'INVALID_CART' };
    merged.set(itemId, (merged.get(itemId) ?? 0) + quantity);
  }

  const byId = new Map(menu.map((m) => [m.id, m]));
  const unavailable: string[] = [];
  for (const id of merged.keys()) {
    const m = byId.get(id);
    if (!m) return { ok: false, error: 'INVALID_CART' };
    if (!m.isAvailable) unavailable.push(id);
  }
  if (unavailable.length) return { ok: false, error: 'ITEM_UNAVAILABLE', itemIds: unavailable };

  let count = 0;
  for (const q of merged.values()) {
    if (q > limits.maxQtyPerItem) return { ok: false, error: 'LIMIT_EXCEEDED', limit: 'per_item' };
    count += q;
  }
  if (count > limits.maxItemsPerOrder) return { ok: false, error: 'LIMIT_EXCEEDED', limit: 'per_order' };

  const lines: PricedLine[] = [...merged].map(([id, quantity]) => {
    const m = byId.get(id)!;
    return { itemId: id, name: m.name, unitPriceKobo: m.priceKobo, quantity, lineTotalKobo: m.priceKobo * quantity };
  });
  return { ok: true, lines, subtotalKobo: lines.reduce((s, l) => s + l.lineTotalKobo, 0) };
}
