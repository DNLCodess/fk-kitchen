import { z } from 'zod';
import { chooseDeliveryOutcome } from '@/server/delivery/customer-choice';
import { getTrackingView } from '@/server/tracking/tracking';

const Input = z.object({ choice: z.enum(['pickup', 'refund']) });

/** Spec §9.1: switch to pickup or cancel after a delivery price change. Returns the updated order. */
export async function POST(request: Request, ctx: RouteContext<'/api/orders/[token]/delivery-choice'>) {
  const { token } = await ctx.params;
  const parsed = Input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: 'INVALID_STATE' }, { status: 400 });
  const r = await chooseDeliveryOutcome(token, parsed.data.choice);
  if (!r.ok) return Response.json(r, { status: 409, headers: { 'Cache-Control': 'no-store' } });
  return Response.json({ ok: true, order: await getTrackingView(token) }, { headers: { 'Cache-Control': 'no-store' } });
}
