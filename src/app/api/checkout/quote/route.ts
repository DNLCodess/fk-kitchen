import { z } from 'zod';
import { quoteDelivery } from '@/server/delivery/quote';
import { clientIp } from '@/server/security/request';

const Input = z.object({
  items: z.array(z.object({ id: z.uuid(), qty: z.number().int().min(1) })).min(1).max(50),
  address: z.string().max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
const STATUS = { OUT_OF_AREA: 422, INVALID_ADDRESS: 422, DELIVERY_UNAVAILABLE: 503, RATE_LIMITED: 429 } as const;

/** Spec §9.1: the delivery company's live price for a confirmed pin. */
export async function POST(request: Request) {
  const parsed = Input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: 'INVALID_ADDRESS' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  const r = await quoteDelivery(parsed.data, { ip: clientIp(request.headers) });
  return Response.json(r, { status: r.ok ? 200 : STATUS[r.error], headers: { 'Cache-Control': 'no-store' } });
}
