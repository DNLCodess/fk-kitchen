import 'server-only';
import { expireOrders, reconcilePayments, reconcileTopUps } from '@/server/payments/reconcile';
import { sendAlert } from '@/server/alerts/alerts';
import { processRefund } from '@/server/payments/refunds';
import { processPaystackEvent } from '@/server/payments/webhook';
import { bookDelivery, bookingKeptFailing } from '@/server/delivery/booking';
import { pollDeliveries, processDeliveryEvent } from '@/server/delivery/updates';
import type { DeadHooks, JobHandlers } from './queue';
import { purgeOldRows } from './retention';

/** Job type → handler. Later tasks register theirs here. */
export function jobHandlers(): JobHandlers {
  return {
    process_paystack_event: processPaystackEvent,
    reconcile_payments: async () => {
      await reconcilePayments();
      await reconcileTopUps();
    },
    expire_orders: async () => void (await expireOrders()),
    purge_old_rows: async () => purgeOldRows(),
    process_refund: async (p) => processRefund(p),
    send_alert: async (p) => sendAlert(p),
    book_delivery: async (p) => void (await bookDelivery(p)),
    process_delivery_event: async (p) => processDeliveryEvent(p),
    poll_deliveries: async () => pollDeliveries(),
  };
}

export function jobDeadHooks(): DeadHooks {
  return { book_delivery: bookingKeptFailing };
}
