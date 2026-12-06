'use server';

import { setDeliveryEnabled, updateDeliverySettings, updateSettings } from '@/server/admin/settings';
import type { DeliveryInput, SettingsInput } from '@/server/admin/settings-rules';
import { withOwner } from '@/server/auth/owner';

export const saveSettingsAction = withOwner(async (_o, input: SettingsInput) => updateSettings(input));

export const setDeliveryAction = withOwner(async (_o, on: boolean) => setDeliveryEnabled(on));

export const saveDeliveryAction = withOwner(async (_o, input: Omit<DeliveryInput, 'deliveryEnabled'>) => updateDeliverySettings(input));
