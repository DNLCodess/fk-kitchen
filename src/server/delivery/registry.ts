import 'server-only';
import { serverEnv } from '@/lib/env';
import type { StoreSettings } from '@/server/catalog/types';
import { ManualDeliveryProvider } from './manual';
import { MockDeliveryProvider } from './mock';
import type { DeliveryProvider, Point } from './types';

type Settings = Pick<StoreSettings, 'deliveryMode' | 'manualDeliveryBands' | 'kitchenLat' | 'kitchenLng' | 'deliveryRadiusKm' | 'prepBufferMin'>;

export function kitchenPoint(s: Pick<StoreSettings, 'kitchenLat' | 'kitchenLng'>): Point | null {
  return s.kitchenLat === null || s.kitchenLng === null ? null : { lat: s.kitchenLat, lng: s.kitchenLng };
}

/**
 * The adapter for new quotes and bookings (FR-17). Null when delivery can't be offered: no kitchen
 * pin yet, or company mode with no company connected (D1).
 */
export function getDeliveryProvider(s: Settings): DeliveryProvider | null {
  if (s.deliveryMode === 'manual') return providerById('manual', s);
  const id = serverEnv().deliveryProvider;
  return id ? providerById(id, s) : null;
}

/** The adapter a delivery was booked with (webhooks, polling, cancel). */
export function providerById(id: string, s: Settings): DeliveryProvider | null {
  const kitchen = kitchenPoint(s);
  if (!kitchen) return null;
  if (id === 'manual') return new ManualDeliveryProvider({ kitchen, bands: s.manualDeliveryBands, radiusKm: s.deliveryRadiusKm, prepBufferMin: s.prepBufferMin });
  // 'test-mock' is the mock under a name the integration tests can find and clean up.
  if ((id === 'mock' || id === 'test-mock') && serverEnv().deliveryProvider === 'mock') return new MockDeliveryProvider({ kitchen, radiusKm: s.deliveryRadiusKm, id });
  return null;
}
