import { z } from 'zod';

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

/** Everything the browser may send at Pay. Prices never come from the client (spec E10). */
export const CheckoutInput = z.object({
  idempotencyKey: z.uuid(),
  items: z.array(z.object({ id: z.uuid(), qty: z.number().int().min(1) })).min(1).max(50),
  customer: z.object({
    name: z.string().trim().min(2).max(80),
    phone: z.string().trim().min(1).max(30),
    email: z.preprocess(emptyToUndefined, z.email().max(120).optional()),
  }),
  fulfillment: z.enum(['pickup', 'delivery']),
  quoteId: z.uuid().optional(),
  deliveryNotes: z.string().trim().max(200).optional(),
  expectedTotalKobo: z.number().int().min(0),
});
export type CheckoutInput = z.infer<typeof CheckoutInput>;
