import { expect, test } from 'vitest';
import { receiptEmail } from '@/server/checkout/receipt-email';

test('uses the customer email when given', () => {
  expect(receiptEmail('ade@mail.com', 'FK-4M8D', 'kitchen@gmail.com')).toBe('ade@mail.com');
});
test('otherwise plus-addresses the kitchen\'s own inbox per order', () => {
  expect(receiptEmail(null, 'FK-4M8D', 'kitchen@gmail.com')).toBe('kitchen+fk-4m8d@gmail.com');
});
