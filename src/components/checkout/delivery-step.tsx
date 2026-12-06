'use client';

import { useState } from 'react';
import { LazyPinMap } from '@/components/maps/lazy-pin-map';
import { formatNaira } from '@/lib/money';

type Point = { lat: number; lng: number };
export type LocateResult = { ok: true; point: Point } | { ok: false; error: string };
export type QuoteResult = { ok: true; quoteId: string; feeKobo: number; etaMin: number; expiresAt: string } | { ok: false; error: string };
export type DeliveryChoice = { quoteId: string; feeKobo: number; etaMin: number; address: string; notes: string };

const QUOTE_ERRORS: Record<string, string> = {
  OUT_OF_AREA: "We don't deliver there yet. You can pick up from the kitchen instead.",
  INVALID_ADDRESS: 'Check the address and try again.',
  RATE_LIMITED: 'Too many tries. Wait a minute and try again.',
  DELIVERY_UNAVAILABLE: "Delivery isn't available right now. You can pick up from the kitchen instead.",
};

/**
 * Typed address, a confirmed pin (the pin decides distance and price), rider notes, then the
 * delivery company's live price (spec FR-6, FR-7, E7, E8).
 */
export function DeliveryStep({
  kitchen,
  locate,
  quote,
  onQuoted,
  onPickup,
  pickupAvailable,
}: {
  kitchen: Point | null;
  locate: (address: string) => Promise<LocateResult>;
  quote: (input: { address: string; lat: number; lng: number }) => Promise<QuoteResult>;
  /** null when the price no longer applies (address or pin changed). */
  onQuoted: (q: DeliveryChoice | null) => void;
  onPickup: () => void;
  pickupAvailable: boolean;
}) {
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [center, setCenter] = useState<Point | null>(null);
  const [pin, setPin] = useState<Point | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [price, setPrice] = useState<DeliveryChoice | null>(null);
  const [busy, setBusy] = useState(false);

  const invalidate = () => {
    if (price) onQuoted(null);
    setPrice(null);
    setProblem(null);
  };

  const find = async () => {
    if (address.trim().length < 3) return setHint('Type your street address first.');
    setBusy(true);
    const r = await locate(address).catch(() => ({ ok: false as const, error: 'DELIVERY_UNAVAILABLE' }));
    setBusy(false);
    invalidate();
    if (r.ok) {
      setCenter(r.point);
      setPin(r.point);
      setHint('Check the pin is on your door. Drag it, or tap the map, to move it.');
    } else if (kitchen) {
      setCenter(kitchen);
      setPin(null);
      setHint("We couldn't find that. Move the pin to your door.");
    } else setProblem(QUOTE_ERRORS.DELIVERY_UNAVAILABLE);
  };

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) return setHint("Your phone didn't share its location. Find your address instead.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        invalidate();
        setCenter(p);
        setPin(p);
        setHint('Check the pin is on your door.');
      },
      () => setHint("Your phone didn't share its location. Find your address instead."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const confirm = async () => {
    if (!pin) return;
    setBusy(true);
    const r = await quote({ address: address.trim(), lat: pin.lat, lng: pin.lng }).catch(() => ({ ok: false as const, error: 'DELIVERY_UNAVAILABLE' }));
    setBusy(false);
    if (r.ok) {
      const choice = { quoteId: r.quoteId, feeKobo: r.feeKobo, etaMin: r.etaMin, address: address.trim(), notes: notes.trim() };
      setPrice(choice);
      setProblem(null);
      onQuoted(choice);
    } else {
      setPrice(null);
      setProblem(QUOTE_ERRORS[r.error] ?? QUOTE_ERRORS.DELIVERY_UNAVAILABLE);
    }
  };

  const offerPickup = problem && pickupAvailable && problem !== QUOTE_ERRORS.INVALID_ADDRESS && problem !== QUOTE_ERRORS.RATE_LIMITED;
  return (
    <section aria-label="Delivery" className="space-y-3 rounded-2xl bg-soft p-4">
      <div>
        <label htmlFor="delivery-address" className="mb-1.5 block text-sm font-semibold">
          Delivery address
        </label>
        <input
          id="delivery-address"
          autoComplete="street-address"
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            invalidate();
          }}
          className="h-12 w-full rounded-xl border-[1.5px] border-line bg-white px-3.5 text-[16px]"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={find} disabled={busy} className="h-12 flex-[1_1_140px] rounded-xl bg-forest px-4 text-[15px] font-semibold whitespace-nowrap text-white disabled:opacity-70">
          Find on map
        </button>
        <button type="button" onClick={useMyLocation} className="h-12 flex-[1_1_140px] rounded-xl border-[1.5px] border-forest bg-white px-4 text-[15px] font-semibold whitespace-nowrap text-forest">
          Use my current location
        </button>
      </div>
      {hint && <p className="text-[14px] text-ink-2">{hint}</p>}
      {center && (
        <LazyPinMap
          center={center}
          pin={pin}
          onPin={(p) => {
            invalidate();
            setPin(p);
          }}
        />
      )}
      {center && (
        <>
          <div>
            <label htmlFor="delivery-notes" className="mb-1.5 block text-sm font-semibold">
              Rider notes (landmark)
            </label>
            <input
              id="delivery-notes"
              value={notes}
              maxLength={200}
              placeholder="e.g. Blue gate opposite the mosque"
              onChange={(e) => {
                setNotes(e.target.value);
                // Notes don't change the price: keep the quote, pass the new notes on.
                if (price) {
                  const next = { ...price, notes: e.target.value.trim() };
                  setPrice(next);
                  onQuoted(next);
                }
              }}
              className="h-12 w-full rounded-xl border-[1.5px] border-line bg-white px-3.5 text-[16px]"
            />
          </div>
          <button type="button" onClick={confirm} disabled={!pin || busy} className="h-12 w-full rounded-xl bg-forest text-[15px] font-semibold whitespace-nowrap text-white disabled:opacity-50">
            Confirm pin
          </button>
        </>
      )}
      {price && (
        <p role="status" className="text-[16px] font-semibold">
          Delivery {formatNaira(price.feeKobo)} · about {price.etaMin} min
        </p>
      )}
      {problem && (
        <div role="alert" className="space-y-2">
          <p className="text-[15px]">{problem}</p>
          {offerPickup && (
            <button type="button" onClick={onPickup} className="h-12 w-full rounded-xl border-[1.5px] border-forest bg-white text-[15px] font-semibold whitespace-nowrap text-forest">
              Switch to pickup
            </button>
          )}
        </div>
      )}
    </section>
  );
}
