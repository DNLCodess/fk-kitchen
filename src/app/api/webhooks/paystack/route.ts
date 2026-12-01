import { kickJobs } from '@/server/jobs/kick';
import { receivePaystackWebhook } from '@/server/payments/webhook';

export async function POST(request: Request) {
  // The signature covers the exact bytes Paystack sent, so read the raw body.
  const raw = await request.text();
  const { status } = await receivePaystackWebhook(raw, request.headers.get('x-paystack-signature'));
  if (status === 200) kickJobs();
  return new Response(null, { status });
}
