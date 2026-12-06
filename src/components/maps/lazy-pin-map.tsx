'use client';

import dynamic from 'next/dynamic';

/** The map only runs in the browser (Leaflet touches `window`), and loads only when shown. */
export const LazyPinMap = dynamic(() => import('./pin-map').then((m) => m.PinMap), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-2xl bg-soft" aria-hidden />,
});
