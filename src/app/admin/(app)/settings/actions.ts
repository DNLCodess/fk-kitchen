'use server';

import { updateSettings } from '@/server/admin/settings';
import type { SettingsInput } from '@/server/admin/settings-rules';
import { withOwner } from '@/server/auth/owner';

export const saveSettingsAction = withOwner(async (_o, input: SettingsInput) => updateSettings(input));
