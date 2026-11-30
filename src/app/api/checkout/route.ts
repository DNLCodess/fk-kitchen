import { checkout } from '@/server/checkout/checkout';
import { checkoutHttpStatus } from '@/server/checkout/http-status';
import { clientIp } from '@/server/security/request';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: 'INVALID_INPUT', fields: [] }, { status: 400 });
  }
  const result = await checkout(body, { ip: clientIp(request.headers) });
  return Response.json(result, { status: checkoutHttpStatus(result), headers: { 'Cache-Control': 'no-store' } });
}
