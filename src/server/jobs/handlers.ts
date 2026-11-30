import 'server-only';
import { processPaystackEvent } from '@/server/payments/webhook';
import type { JobHandlers } from './queue';

/** Job type → handler. Later tasks register theirs here. */
export function jobHandlers(): JobHandlers {
  return {
    process_paystack_event: processPaystackEvent,
  };
}
