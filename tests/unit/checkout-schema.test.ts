import { randomUUID } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { CheckoutInput } from '@/server/checkout/schema';

const valid = () => ({
  idempotencyKey: randomUUID(),
  items: [{ id: randomUUID(), qty: 2 }],
  customer: { name: '  Adebola Ogunleye ', phone: '0905 944 5993' },
  fulfillment: 'pickup',
  expectedTotalKobo: 91371,
});

describe('CheckoutInput', () => {
  test('accepts a valid pickup checkout and trims the name', () => {
    const r = CheckoutInput.safeParse(valid());
    expect(r.success && r.data.customer.name).toBe('Adebola Ogunleye');
  });
  test.each([
    ['no items', { items: [] }],
    ['51 lines', { items: Array.from({ length: 51 }, () => ({ id: randomUUID(), qty: 1 })) }],
    ['qty 0', { items: [{ id: randomUUID(), qty: 0 }] }],
    ['non-uuid id', { items: [{ id: 'fish', qty: 1 }] }],
    ['1-char name', { customer: { name: 'A', phone: '0905 944 5993' } }],
    ['bad email', { customer: { name: 'Ade', phone: '0905 944 5993', email: 'nope' } }],
    ['negative expected total', { expectedTotalKobo: -1 }],
  ])('rejects %s', (_label, patch) => {
    expect(CheckoutInput.safeParse({ ...valid(), ...patch }).success).toBe(false);
  });
  test('treats an empty email as absent', () => {
    const r = CheckoutInput.safeParse({ ...valid(), customer: { name: 'Ade', phone: '0905', email: '' } });
    expect(r.success && r.data.customer.email).toBeUndefined();
  });
});
