import 'server-only';
import { connection } from 'next/server';
import { storeCopy } from '@/lib/store-copy';
import type { StoreSettings } from '@/server/catalog/types';
import { getStoreState } from './hours';

/** Open/closed state for this request. Must render inside <Suspense> (it reads the clock). */
export async function getStoreNow(settings: StoreSettings) {
  await connection();
  const now = new Date();
  const state = getStoreState(now, settings);
  return { state, copy: storeCopy(state, now, settings.openTime, settings.closeTime) };
}
