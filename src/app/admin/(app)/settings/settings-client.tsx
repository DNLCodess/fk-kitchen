'use client';

import { useState, useTransition } from 'react';
import { SettingsForm, type SettingsValues } from '@/components/admin/settings-form';
import { saveSettingsAction } from './actions';

const FIELD_NAMES: Record<string, string> = { closeTime: 'closing time', kitchenPhone: 'WhatsApp number', prepBufferMin: 'ready time', deliveryRadiusKm: 'delivery radius' };

export function SettingsClient({ initial }: { initial: SettingsValues }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <>
      {msg?.ok && <p role="status" className="mb-4 rounded-2xl bg-[var(--ok-tint)] px-4 py-3 text-[17px] text-[var(--ok)]">{msg.text}</p>}
      <SettingsForm
        initial={initial}
        busy={pending}
        error={msg && !msg.ok ? msg.text : null}
        onSubmit={(v) =>
          start(async () => {
            const r = await saveSettingsAction(v);
            if (r.ok) setMsg({ ok: true, text: 'Saved. The website shows the new settings now.' });
            else setMsg({ ok: false, text: 'fields' in r && r.fields.length ? `Check the ${r.fields.map((f) => FIELD_NAMES[f] ?? f).join(', ')}.` : 'Your session ended. Sign in again.' });
          })
        }
      />
    </>
  );
}
