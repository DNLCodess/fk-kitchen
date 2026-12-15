'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { serverEnv } from '@/lib/env';
import { getStoreSettingsFresh } from '@/server/catalog/fresh';
import { MockDeliveryProvider } from '@/server/delivery/mock';
import { kitchenPoint } from '@/server/delivery/registry';
import type { NormalizedStatus } from '@/server/delivery/types';
import { receiveDeliveryWebhook } from '@/server/delivery/webhook';
import { runDueJobs } from '@/server/jobs/runner';

/** Dev-only: behave like the delivery company and send a signed status webhook (plan Task 8). */
export async function pushMockStatus(ref: string, providerRef: string, provider: string, status: NormalizedStatus): Promise<void> {
  if (serverEnv().appEnv !== 'local' || serverEnv().deliveryProvider !== 'mock') throw new Error('Mock delivery is disabled');
  const settings = await getStoreSettingsFresh();
  const kitchen = kitchenPoint(settings);
  if (!kitchen) throw new Error('Set the kitchen pin first');
  const mock = new MockDeliveryProvider({ kitchen, radiusKm: settings.deliveryRadiusKm, id: provider });
  MockDeliveryProvider.setStatus(providerRef, status, status === 'rider_assigned' ? { name: 'Tunde (test rider)', phone: '+2348000000099' } : undefined);
  const body = JSON.stringify({
    eventId: `dev_${randomUUID()}`,
    providerRef,
    status,
    rider: status === 'rider_assigned' ? { name: 'Tunde (test rider)', phone: '+2348000000099' } : undefined,
    at: new Date().toISOString(),
  });
  await receiveDeliveryWebhook(provider, new Request('http://localhost/api/webhooks/delivery/mock', { method: 'POST', body, headers: { 'x-mock-signature': mock.sign(body) } }), { settings, provider: mock });
  await runDueJobs({ budgetMs: 5000 });
  revalidatePath(`/dev/delivery/${ref}`);
}
