'use client';

import { useState } from 'react';
import { LazyPinMap } from '@/components/maps/lazy-pin-map';
import type { DeliveryBand } from '@/server/catalog/types';

type Values = { deliveryEnabled: boolean; deliveryMode: 'provider' | 'manual'; kitchenLat: number | null; kitchenLng: number | null; bands: DeliveryBand[] };
type Saved = { deliveryMode: 'provider' | 'manual'; kitchenLat: number | null; kitchenLng: number | null; manualDeliveryBands: DeliveryBand[] };
type Result = { ok: boolean; fields?: string[] };

const IBADAN = { lat: 7.3878, lng: 3.8964 };
const field = 'h-14 w-full rounded-xl border-[1.5px] border-line px-4 text-[18px]';
const label = 'mb-2 block text-[16px] font-semibold';

/**
 * Delivery on the owner's settings page (FR-21, FR-30): one-tap switch, company or own rider,
 * the kitchen's pin, and own-rider prices by distance.
 */
export function DeliverySettings({
  initial,
  companyConnected,
  onToggle,
  onSave,
}: {
  initial: Values;
  companyConnected: boolean;
  onToggle: (on: boolean) => Promise<Result>;
  onSave: (v: Saved) => Promise<Result>;
}) {
  const [on, setOn] = useState(initial.deliveryEnabled);
  const [mode, setMode] = useState(initial.deliveryMode);
  const [pin, setPin] = useState(initial.kitchenLat !== null && initial.kitchenLng !== null ? { lat: initial.kitchenLat, lng: initial.kitchenLng } : null);
  // Edited in naira; stored in kobo.
  const [bands, setBands] = useState(initial.bands.map((b) => ({ upToKm: String(b.upToKm), naira: String(b.feeKobo / 100) })));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    const next = !on;
    setOn(next);
    setMessage(null);
    const r = await onToggle(next).catch(() => ({ ok: false }));
    if (!r.ok) {
      setOn(!next);
      setMessage({
        ok: false,
        text:
          mode === 'provider' && !companyConnected
            ? 'No delivery company is connected. Choose "My own rider" and save, then switch delivery on.'
            : 'Set the kitchen pin and your delivery prices first, then switch delivery on.',
      });
    }
  };

  const save = async () => {
    setBusy(true);
    const r = await onSave({
      deliveryMode: mode,
      kitchenLat: pin?.lat ?? null,
      kitchenLng: pin?.lng ?? null,
      manualDeliveryBands: bands.filter((b) => b.upToKm !== '' || b.naira !== '').map((b) => ({ upToKm: Number(b.upToKm), feeKobo: Math.round(Number(b.naira) * 100) })),
    }).catch(() => ({ ok: false }) as Result);
    setBusy(false);
    setMessage(
      r.ok
        ? { ok: true, text: 'Saved.' }
        : { ok: false, text: r.fields?.includes('deliveryMode') ? 'No delivery company is connected yet: keep "My own rider", or switch delivery off first.' : r.fields?.includes('kitchenPin') ? 'Put the kitchen pin inside Ibadan.' : r.fields?.includes('manualDeliveryBands') ? 'Check the prices: distances must go up, within your delivery radius.' : "Couldn't save. Try again." },
    );
  };

  return (
    <section aria-label="Delivery settings" className="space-y-5 rounded-2xl border-[1.5px] border-line p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[20px]">Delivery</h2>
        <button type="button" role="switch" aria-checked={on} aria-label="Delivery" onClick={toggle} className="flex h-12 w-[76px] shrink-0 items-center justify-center">
          <span className={`relative h-9 w-16 rounded-full transition-colors ${on ? 'bg-forest' : 'bg-[#C5CCC8]'}`}>
            <span className={`absolute top-1 h-7 w-7 rounded-full bg-white transition-all ${on ? 'left-8' : 'left-1'}`} />
          </span>
        </button>
      </div>
      <p className="text-[17px] text-[var(--owner-ink-2)]">{on ? 'Customers can choose delivery.' : 'Pickup only. Switch on when delivery is ready.'}</p>

      <fieldset>
        <legend className={label}>Who delivers</legend>
        <div className="flex flex-col gap-2">
          {(['provider', 'manual'] as const).map((m) => (
            <label key={m} className="flex min-h-12 items-center gap-3 text-[17px]">
              <input type="radio" name="deliveryMode" checked={mode === m} onChange={() => setMode(m)} className="h-6 w-6" />
              {m === 'provider' ? 'Delivery company' : 'My own rider'}
            </label>
          ))}
        </div>
        {mode === 'provider' && !companyConnected && (
          <p className="mt-2 text-[17px] text-[#4A2E00]">No delivery company connected yet. Use your own rider, or keep delivery off.</p>
        )}
      </fieldset>

      <div>
        <p className={label}>Kitchen location</p>
        <p className="mb-2 text-[16px] text-[var(--owner-ink-2)]">Tap the map at the kitchen door. Distances and prices are measured from here.</p>
        <LazyPinMap center={pin ?? IBADAN} pin={pin} onPin={setPin} label="Map: tap the kitchen's location" />
      </div>

      {mode === 'manual' && (
        <fieldset className="space-y-3">
          <legend className={label}>Own-rider prices by distance</legend>
          {bands.map((b, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <div>
                <label htmlFor={`band-km-${i}`} className="mb-1 block text-[15px]">{`Band ${i + 1} up to (km)`}</label>
                <input id={`band-km-${i}`} aria-label={`Band ${i + 1} up to (km)`} inputMode="decimal" value={b.upToKm} onChange={(e) => setBands(bands.map((x, j) => (j === i ? { ...x, upToKm: e.target.value } : x)))} className={field} />
              </div>
              <div>
                <label htmlFor={`band-fee-${i}`} className="mb-1 block text-[15px]">{`Band ${i + 1} price (₦)`}</label>
                <input id={`band-fee-${i}`} aria-label={`Band ${i + 1} price (₦)`} inputMode="numeric" value={b.naira} onChange={(e) => setBands(bands.map((x, j) => (j === i ? { ...x, naira: e.target.value } : x)))} className={field} />
              </div>
              <button type="button" aria-label={`Remove band ${i + 1}`} onClick={() => setBands(bands.filter((_, j) => j !== i))} className="h-14 w-14 rounded-xl border-[1.5px] border-line text-[22px]">
                ×
              </button>
            </div>
          ))}
          {bands.length < 6 && (
            <button type="button" onClick={() => setBands([...bands, { upToKm: '', naira: '' }])} className="h-12 w-full rounded-xl border-[1.5px] border-forest text-[17px] font-semibold whitespace-nowrap text-forest">
              Add a distance band
            </button>
          )}
        </fieldset>
      )}

      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-[17px] ${message.ok ? 'text-[var(--ok)]' : 'text-[var(--danger)]'}`}>
          {message.text}
        </p>
      )}
      <button type="button" disabled={busy} onClick={save} className="h-14 w-full rounded-2xl bg-forest text-[17px] font-semibold whitespace-nowrap text-white disabled:opacity-60">
        Save delivery settings
      </button>
    </section>
  );
}
