import 'server-only';
import { serverEnv } from '@/lib/env';
import { IBADAN_BOX } from '@/server/delivery/distance';
import { RetryableError } from '@/server/delivery/errors';
import type { Point } from '@/server/delivery/types';

/** Turns a typed address into a starting point for the map pin (spec E8). The customer's pin wins. */
export interface Geocoder {
  search(address: string): Promise<Point | null>;
}

const TIMEOUT_MS = 5000; // spec §12

/**
 * OpenStreetMap's Nominatim, once per "Find on map" tap (never per keystroke: usage policy).
 * Only the typed address is sent, with a generic client name.
 */
export class NominatimGeocoder implements Geocoder {
  constructor(private readonly fetchFn: typeof fetch = fetch) {}

  async search(address: string): Promise<Point | null> {
    const b = IBADAN_BOX;
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.search = new URLSearchParams({
      format: 'jsonv2',
      limit: '1',
      countrycodes: 'ng',
      viewbox: `${b.minLng},${b.maxLat},${b.maxLng},${b.minLat}`,
      bounded: '1',
      q: address,
    }).toString();
    let res: Response;
    try {
      res = await this.fetchFn(url.toString(), { headers: { 'User-Agent': 'FKKitchen-Ordering/1.0', Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
      throw new RetryableError(`Geocoder unreachable: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (!res.ok) throw new RetryableError(`Geocoder answered ${res.status}`);
    const rows = (await res.json()) as { lat: string; lon: string }[];
    const first = rows[0];
    return first ? { lat: Number(first.lat), lng: Number(first.lon) } : null;
  }
}

/** For tests and offline development: answers from a fixed map, or a fallback point. */
export class FakeGeocoder implements Geocoder {
  constructor(
    private readonly places: Record<string, Point>,
    private readonly fallback: Point | null = null,
  ) {}
  async search(address: string): Promise<Point | null> {
    return this.places[address.trim().toLowerCase()] ?? this.fallback;
  }
}

/** Nominatim, unless a developer chose the offline fake (local only; env.ts enforces it). */
export function getGeocoder(): Geocoder {
  if (serverEnv().geocoder === 'fake') return new FakeGeocoder({}, { lat: 7.4352, lng: 3.9133 }); // Bodija
  return new NominatimGeocoder();
}
