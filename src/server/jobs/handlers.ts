import 'server-only';
import { expireOrders, reconcilePayments } from '@/server/payments/reconcile';
import { sendAlert } from '@/server/alerts/alerts';
import { processRefund } from '@/server/payments/refunds';
import { processPaystackEvent } from '@/server/payments/webhook';
import type { JobHandlers } from './queue';
import { purgeOldRows } from './retention';

/** Job type → handler. Later tasks register theirs here. */
export function jobHandlers(): JobHandlers {
  return {
    process_paystack_event: processPaystackEvent,
    reconcile_payments: async () => void (await reconcilePayments()),
    expire_orders: async () => void (await expireOrders()),
    purge_old_rows: async () => purgeOldRows(),
    process_refund: async (p) => processRefund(p),
    send_alert: async (p) => sendAlert(p),
  };
}
