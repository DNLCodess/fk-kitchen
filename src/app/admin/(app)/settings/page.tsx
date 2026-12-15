import { Suspense } from 'react';
import { requireOwner } from '@/server/auth/owner';
import { serverEnv } from '@/lib/env';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import { SettingsClient } from './settings-client';

export const metadata = { title: 'Settings' };

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-5">
      <h1 className="mb-4 text-[28px]">Settings</h1>
      <Suspense fallback={<p className="text-[17px]">Loading…</p>}>
        <Inner />
      </Suspense>
    </main>
  );
}

async function Inner() {
  await requireOwner();
  const s = await getStoreSettingsFresh();
  return (
    <SettingsClient
      companyConnected={serverEnv().deliveryProvider !== null}
      delivery={{ deliveryEnabled: s.deliveryEnabled, deliveryMode: s.deliveryMode, kitchenLat: s.kitchenLat, kitchenLng: s.kitchenLng, bands: s.manualDeliveryBands }}
      initial={{ openTime: s.openTime, closeTime: s.closeTime, prepBufferMin: s.prepBufferMin, maxQtyPerItem: s.maxQtyPerItem, maxItemsPerOrder: s.maxItemsPerOrder, kitchenPhone: s.kitchenPhone, pickupEnabled: s.pickupEnabled, deliveryRadiusKm: s.deliveryRadiusKm, closedMessage: s.closedMessage ?? '' }}
    />
  );
}
