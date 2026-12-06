import { describe, expect, test } from 'vitest';
import { OutOfAreaError } from '@/server/delivery/errors';
import type { DeliveryProvider, Point } from '@/server/delivery/types';

const sender = { name: 'FK Kitchen', phone: '+2349059445993' };
const recipient = { name: 'Automated Test', phone: '+2348000000000' };

/**
 * Every delivery adapter must pass this suite (spec §9.3). The real company's adapter is added
 * later and runs the same checks.
 */
export function runDeliveryContract(name: string, make: () => DeliveryProvider, opts: { kitchen: Point }) {
  const near = { lat: opts.kitchen.lat + 0.02, lng: opts.kitchen.lng, address: '2 Test Close, Ibadan' };
  const far = { lat: opts.kitchen.lat + 0.36, lng: opts.kitchen.lng, address: 'Far away' };
  const items = [{ name: 'Moinmoin', qty: 2 }];

  describe(`${name} meets the delivery contract`, () => {
    test('a quote inside the area has a fee and a future expiry', async () => {
      const q = await make().getQuote({ pickup: opts.kitchen, dropoff: near, items });
      expect(q.feeKobo).toBeGreaterThan(0);
      expect(q.etaMin).toBeGreaterThan(0);
      expect(q.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    test('a dropoff 40 km away is out of area', async () => {
      await expect(make().getQuote({ pickup: opts.kitchen, dropoff: far, items })).rejects.toBeInstanceOf(OutOfAreaError);
    });

    test('book, find, status and cancel agree on one booking', async () => {
      const p = make();
      const quote = await p.getQuote({ pickup: opts.kitchen, dropoff: near, items });
      const ref = `FK-CT${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const booked = await p.book({ quote, orderRef: ref, sender, recipient, notes: 'Blue gate' });
      expect(booked.providerRef).toBeTruthy();
      expect(booked.bookedFeeKobo).toBe(quote.feeKobo);
      expect(await p.findBooking(ref)).toEqual({ providerRef: booked.providerRef, bookedFeeKobo: booked.bookedFeeKobo });
      expect((await p.getStatus(booked.providerRef)).providerRef).toBe(booked.providerRef);
      expect((await p.cancel(booked.providerRef)).cancellationFeeKobo).toBeGreaterThanOrEqual(0);
    });

    test('an order ref that was never booked is not found', async () => {
      expect(await make().findBooking('FK-NEVER')).toBeNull();
    });
  });
}
