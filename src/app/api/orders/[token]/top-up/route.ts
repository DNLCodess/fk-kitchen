import { startTopUp } from '@/server/delivery/customer-choice';
import { clientIp } from '@/server/security/request';

const STATUS = { NO_ACTION_REQUIRED: 409, PAYMENT_PROVIDER_DOWN: 503, RATE_LIMITED: 429 } as const;

/** Spec §9.1: pay the delivery price difference. */
export async function POST(request: Request, ctx: RouteContext<'/api/orders/[token]/top-up'>) {
  const { token } = await ctx.params;
  const r = await startTopUp(token, { ip: clientIp(request.headers) });
  return Response.json(r, { status: r.ok ? 200 : STATUS[r.error], headers: { 'Cache-Control': 'no-store' } });
}
