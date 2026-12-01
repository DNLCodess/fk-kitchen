'use client';

import { useState } from 'react';

export type SettingsValues = {
  openTime: string;
  closeTime: string;
  prepBufferMin: number;
  maxQtyPerItem: number;
  maxItemsPerOrder: number;
  kitchenPhone: string;
  pickupEnabled: boolean;
  deliveryRadiusKm: number;
  closedMessage: string;
};

const field = 'h-14 w-full rounded-xl border-[1.5px] border-line px-4 text-[18px]';
const label = 'mb-2 block text-[16px] font-semibold';

/** Everything the owner can change without a developer (FR-30, mockup screens-5). */
export function SettingsForm({ initial, onSubmit, busy = false, error }: { initial: SettingsValues; onSubmit: (v: SettingsValues) => void; busy?: boolean; error?: string | null }) {
  const [v, setV] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const num = (k: keyof SettingsValues) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: Number(e.target.value) });
  const str = (k: keyof SettingsValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <form
      className="space-y-5 pb-28"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.openTime >= v.closeTime) return setProblem('The kitchen must close after it opens.');
        setProblem(null);
        onSubmit(v);
      }}
    >
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-2 text-[19px] font-semibold">Opening hours (Lagos time)</legend>
        <div>
          <label htmlFor="openTime" className={label}>Opens</label>
          <input id="openTime" type="time" value={v.openTime} onChange={str('openTime')} className={field} />
        </div>
        <div>
          <label htmlFor="closeTime" className={label}>Closes</label>
          <input id="closeTime" type="time" value={v.closeTime} onChange={str('closeTime')} className={field} />
        </div>
      </fieldset>
      <div>
        <label htmlFor="closedMessage" className={label}>Message while not taking orders (optional)</label>
        <textarea id="closedMessage" value={v.closedMessage} onChange={str('closedMessage')} maxLength={160} rows={2} placeholder="e.g. Closed for the public holiday. Back on Monday." className="w-full rounded-xl border-[1.5px] border-line px-4 py-3 text-[18px]" />
      </div>
      <div>
        <label htmlFor="prepBufferMin" className={label}>Minutes to have an order ready</label>
        <input id="prepBufferMin" type="number" inputMode="numeric" min={0} max={240} value={v.prepBufferMin} onChange={num('prepBufferMin')} className={field} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="maxQtyPerItem" className={label}>Most of one item</label>
          <input id="maxQtyPerItem" type="number" inputMode="numeric" min={1} value={v.maxQtyPerItem} onChange={num('maxQtyPerItem')} className={field} />
        </div>
        <div>
          <label htmlFor="maxItemsPerOrder" className={label}>Most per order</label>
          <input id="maxItemsPerOrder" type="number" inputMode="numeric" min={1} value={v.maxItemsPerOrder} onChange={num('maxItemsPerOrder')} className={field} />
        </div>
      </div>
      <div>
        <label htmlFor="kitchenPhone" className={label}>Kitchen WhatsApp number</label>
        <input id="kitchenPhone" type="tel" inputMode="tel" value={v.kitchenPhone} onChange={str('kitchenPhone')} className={field} />
      </div>
      <label className="flex min-h-14 items-center gap-3 rounded-xl border-[1.5px] border-line px-4 text-[17px]">
        <input type="checkbox" checked={v.pickupEnabled} onChange={(e) => setV({ ...v, pickupEnabled: e.target.checked })} className="h-6 w-6" />
        Offer pickup
      </label>
      <p className="text-[16px] text-[var(--owner-ink-2)]">Delivery settings arrive with delivery (coming next).</p>
      {(problem || error) && (
        <p role="alert" className="rounded-xl bg-[var(--danger-tint)] px-4 py-3 text-[16px] text-[var(--danger)]">
          {problem ?? error}
        </p>
      )}
      <div className="fixed inset-x-0 bottom-[76px] z-30 border-t border-line bg-white px-4 py-3">
        <button type="submit" disabled={busy} className="mx-auto block h-14 w-full max-w-xl rounded-2xl bg-forest text-[17px] font-semibold whitespace-nowrap text-white disabled:opacity-60">
          {busy ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </form>
  );
}
