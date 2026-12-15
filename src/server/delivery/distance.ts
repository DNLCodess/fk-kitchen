import type { Point } from './types';

/** Ibadan, generously (spec E8: a pin outside Ibadan is rejected). */
export const IBADAN_BOX = { minLat: 7.2, maxLat: 7.55, minLng: 3.75, maxLng: 4.1 } as const;

/** Straight-line distance in km. */
export function haversineKm(a: Point, b: Point): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function inIbadan(p: Point): boolean {
  return p.lat >= IBADAN_BOX.minLat && p.lat <= IBADAN_BOX.maxLat && p.lng >= IBADAN_BOX.minLng && p.lng <= IBADAN_BOX.maxLng;
}

/** Inside Ibadan and within the delivery radius of the kitchen (FR-7, E7). */
export function inServiceArea(p: Point, kitchen: Point, radiusKm: number): boolean {
  return inIbadan(p) && haversineKm(p, kitchen) <= radiusKm;
}
