'use client';

import { LazyPinMap } from '@/components/maps/lazy-pin-map';

/**
 * A display map of the kitchen for the contact page. PinMap needs a client
 * `onPin` callback, which a server page can't pass, so this thin client wrapper
 * supplies a no-op. (A true read-only map variant is deferred — see 4.11.)
 */
export function ContactMap({ lat, lng }: { lat: number; lng: number }) {
  const point = { lat, lng };
  return <LazyPinMap center={point} pin={point} onPin={() => {}} label="FK Kitchen, Old Ife Road, Ibadan" />;
}
