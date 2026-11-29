import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AppError, ConflictError, InvalidTransitionError } from '@/lib/errors';
import type { Database, Json } from '@/lib/supabase/database.types';
import { canTransition, type Fulfillment, type OrderStatus } from './state-machine';

export type TransitionInput = {
  orderId: string;
  from: OrderStatus;
  to: OrderStatus;
  expectedVersion: number;
  actor: string;
  fulfillment: Fulfillment;
  reason?: string;
  data?: Record<string, unknown>;
};

/**
 * The only writer of orders.status (spec §7). Checks the transition table first, then does an
 * atomic compare-and-set in Postgres that also writes the order_events row.
 */
export async function transitionOrder(db: SupabaseClient<Database>, input: TransitionInput): Promise<{ version: number }> {
  if (!canTransition(input.from, input.to, { fulfillment: input.fulfillment })) {
    throw new InvalidTransitionError(input.from, input.to);
  }
  const { data, error } = await db.rpc('transition_order', {
    p_order_id: input.orderId,
    p_from: input.from,
    p_to: input.to,
    p_expected_version: input.expectedVersion,
    p_actor: input.actor,
    p_reason: input.reason,
    p_data: (input.data ?? {}) as Json,
  });
  if (error) {
    if (error.code === 'P0409') throw new ConflictError();
    throw new AppError('TRANSITION_FAILED', error.message);
  }
  return { version: data };
}
