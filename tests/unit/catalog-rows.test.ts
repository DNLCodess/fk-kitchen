import { expect, test } from 'vitest';
import { menuRow, settingsRow } from '@/server/catalog/rows';

test('menu rows map to MenuItem with numeric kobo (bigint arrives as string)', () => {
  const m = menuRow.parse({
    id: '1', slug: 'egg-and-fish', name: 'Egg & Fish', description: null, price_kobo: '90000',
    image_path: null, is_available: true, is_featured: true, badge: 'Best Seller', sort_order: 0,
  });
  expect(m.priceKobo).toBe(90000);
  expect(m.isFeatured).toBe(true);
});

test('menu rows with a zero or fractional price are rejected', () => {
  const base = { id: '1', slug: 's', name: 'n', description: null, image_path: null, is_available: true, is_featured: false, badge: null, sort_order: 0 };
  expect(() => menuRow.parse({ ...base, price_kobo: 0 })).toThrow();
  expect(() => menuRow.parse({ ...base, price_kobo: 10.5 })).toThrow();
});

test('settings times are normalised to HH:MM', () => {
  const s = settingsRow.parse({
    accepting_orders: true, open_time: '09:00:00', close_time: '17:00:00', pickup_enabled: true, delivery_enabled: true,
    delivery_radius_km: '10.00', prep_buffer_min: 15, max_qty_per_item: 20, max_items_per_order: 50,
    kitchen_address: 'E9/341 Olaogun, Old Ife Road, Ibadan', kitchen_lat: null, kitchen_lng: null, kitchen_phone: '+2349059445993',
  });
  expect(s.openTime).toBe('09:00');
  expect(s.closeTime).toBe('17:00');
  expect(s.deliveryRadiusKm).toBe(10);
});
