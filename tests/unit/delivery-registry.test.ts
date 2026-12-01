import { beforeEach, expect, test, vi } from 'vitest';
import type { StoreSettings } from '@/server/catalog/types';

const env = vi.hoisted(() => ({ deliveryProvider: null as 'mock' | null, appEnv: 'local' }));
vi.mock('@/lib/env', () => ({ serverEnv: () => env }));
const { getDeliveryProvider, providerById } = await import('@/server/delivery/registry');

const settings = (over: Partial<StoreSettings> = {}) =>
  ({ deliveryMode: 'provider', manualDeliveryBands: [], kitchenLat: 7.3878, kitchenLng: 3.8964, deliveryRadiusKm: 10, prepBufferMin: 15, ...over }) as StoreSettings;
beforeEach(() => {
  env.deliveryProvider = null;
});

test('no delivery company connected means no provider (D1)', () => {
  expect(getDeliveryProvider(settings())).toBeNull();
});

test('DELIVERY_PROVIDER=mock gives the mock in company mode', () => {
  env.deliveryProvider = 'mock';
  expect(getDeliveryProvider(settings())?.id).toBe('mock');
});

test('no kitchen pin means no provider', () => {
  env.deliveryProvider = 'mock';
  expect(getDeliveryProvider(settings({ kitchenLat: null }))).toBeNull();
});

test('providerById finds the mock under its test id, and nothing unknown', () => {
  env.deliveryProvider = 'mock';
  expect(providerById('test-mock', settings())?.id).toBe('test-mock');
  expect(providerById('acme', settings())).toBeNull();
});

test('own-rider mode uses the manual adapter, company or not', () => {
  expect(getDeliveryProvider(settings({ deliveryMode: 'manual' }))?.id).toBe('manual');
});
