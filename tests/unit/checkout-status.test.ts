import { expect, test } from 'vitest';
import { checkoutHttpStatus } from '@/server/checkout/http-status';

test.each([
  [{ ok: true }, 200],
  [{ ok: false, error: 'PRICE_CHANGED' }, 409],
  [{ ok: false, error: 'QUOTE_EXPIRED' }, 409],
  [{ ok: false, error: 'ITEM_UNAVAILABLE' }, 409],
  [{ ok: false, error: 'PAYMENT_STARTING' }, 409],
  [{ ok: false, error: 'INVALID_INPUT' }, 422],
  [{ ok: false, error: 'LIMIT_EXCEEDED' }, 422],
  [{ ok: false, error: 'DELIVERY_UNAVAILABLE' }, 422],
  [{ ok: false, error: 'STORE_CLOSED' }, 423],
  [{ ok: false, error: 'RATE_LIMITED' }, 429],
  [{ ok: false, error: 'PAYMENT_PROVIDER_DOWN' }, 503],
] as const)('%j → %i', (result, status) => {
  expect(checkoutHttpStatus(result as never)).toBe(status);
});
