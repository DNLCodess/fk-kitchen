import { receiveDeliveryWebhook } from '@/server/delivery/webhook';
import { kickJobs } from '@/server/jobs/kick';

/** Spec §9.2: a delivery company's status webhook, verified by its adapter. */
export async function POST(request: Request, ctx: RouteContext<'/api/webhooks/delivery/[provider]'>) {
  const { provider } = await ctx.params;
  const { status } = await receiveDeliveryWebhook(provider, request);
  if (status === 200) kickJobs();
  return new Response(null, { status });
}
