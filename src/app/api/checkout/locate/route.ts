import { z } from 'zod';
import { locateAddress } from '@/server/delivery/quote';
import { clientIp } from '@/server/security/request';

const Input = z.object({ address: z.string().max(200) });
const STATUS = { INVALID_ADDRESS: 422, DELIVERY_UNAVAILABLE: 503, RATE_LIMITED: 429 } as const;

/** One geocode for "Find on map" (spec E8). */
export async function POST(request: Request) {
  const parsed = Input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: 'INVALID_ADDRESS' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  const r = await locateAddress(parsed.data.address, { ip: clientIp(request.headers) });
  return Response.json(r, { status: r.ok ? 200 : STATUS[r.error], headers: { 'Cache-Control': 'no-store' } });
}
