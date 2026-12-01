import 'server-only';
import { z } from 'zod';
import { CURRENCY, PAYSTACK_TIMEOUT_MS } from '@/config/payments';
import {
  PaystackRejectedError,
  PaystackUnavailableError,
  VERIFY_STATUSES,
  type InitializeInput,
  type PaystackClient,
  type RefundResult,
  type VerifiedTransaction,
  type VerifyStatus,
} from './types';

// Shapes per PaystackHQ/openapi (transaction/Initialize.yaml) and Paystack's official plugins.
// https://paystack.com/docs/api/transaction/
const initializeResponse = z.object({
  status: z.literal(true),
  data: z.object({ authorization_url: z.string().url(), access_code: z.string() }),
});
const verifyResponse = z.object({
  status: z.literal(true),
  data: z.object({
    reference: z.string(),
    status: z.string(),
    amount: z.number().int(),
    currency: z.string(),
    paid_at: z.string().nullable().optional(),
    channel: z.string().nullable().optional(),
    fees: z.number().int().nullable().optional(),
  }),
});

// POST /refund body per PaystackHQ/openapi schemas/refund/Create.yaml; response read leniently.
const refundResponse = z.object({
  status: z.literal(true),
  data: z.object({ id: z.union([z.number(), z.string()]), status: z.string().optional() }),
});

const BASE = 'https://api.paystack.co';

export class HttpPaystackClient implements PaystackClient {
  constructor(
    private readonly secretKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<unknown> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${BASE}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.secretKey}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(PAYSTACK_TIMEOUT_MS),
      });
    } catch (e) {
      throw new PaystackUnavailableError(e instanceof Error ? e.name : 'network error');
    }
    if (res.status >= 500) throw new PaystackUnavailableError(`HTTP ${res.status}`);
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new PaystackUnavailableError(`unparseable response (HTTP ${res.status})`);
    }
    if (res.status >= 400) {
      const message = (json as { message?: unknown })?.message;
      throw new PaystackRejectedError(res.status, typeof message === 'string' ? message : 'request rejected');
    }
    return json;
  }

  async initialize(i: InitializeInput) {
    const json = await this.call('POST', '/transaction/initialize', {
      email: i.email,
      amount: i.amountKobo,
      currency: CURRENCY,
      reference: i.reference,
      callback_url: i.callbackUrl,
      metadata: JSON.stringify(i.metadata),
    });
    const r = initializeResponse.safeParse(json);
    if (!r.success) throw new PaystackUnavailableError('unexpected initialize response');
    return { authorizationUrl: r.data.data.authorization_url, accessCode: r.data.data.access_code };
  }

  async refund(reference: string, amountKobo: number, note: string): Promise<RefundResult> {
    const json = await this.call('POST', '/refund', { transaction: reference, amount: amountKobo, currency: CURRENCY, merchant_note: note });
    const r = refundResponse.safeParse(json);
    if (!r.success) throw new PaystackUnavailableError('unexpected refund response');
    const s = r.data.data.status;
    return { providerRef: String(r.data.data.id), status: s === 'processed' ? 'processed' : s === 'failed' ? 'failed' : 'pending' };
  }

  async verify(reference: string): Promise<VerifiedTransaction> {
    const json = await this.call('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
    const r = verifyResponse.safeParse(json);
    if (!r.success) throw new PaystackUnavailableError('unexpected verify response');
    const d = r.data.data;
    const status: VerifyStatus = (VERIFY_STATUSES as readonly string[]).includes(d.status) ? (d.status as VerifyStatus) : 'pending';
    return {
      reference: d.reference,
      status,
      amountKobo: d.amount,
      currency: d.currency,
      paidAt: d.paid_at ?? null,
      channel: d.channel ?? null,
      feesKobo: d.fees ?? null,
      raw: json,
    };
  }
}
