import { AppError } from '@/lib/errors';

export const VERIFY_STATUSES = ['success', 'failed', 'abandoned', 'ongoing', 'pending', 'processing', 'queued', 'reversed'] as const;
export type VerifyStatus = (typeof VERIFY_STATUSES)[number];

export type VerifiedTransaction = {
  reference: string;
  status: VerifyStatus;
  amountKobo: number;
  currency: string;
  paidAt: string | null;
  channel: string | null;
  feesKobo: number | null;
  raw: unknown;
};

export type InitializeInput = {
  reference: string;
  amountKobo: number;
  email: string;
  callbackUrl: string;
  metadata: Record<string, unknown>;
};

export interface PaystackClient {
  initialize(i: InitializeInput): Promise<{ authorizationUrl: string; accessCode: string }>;
  verify(reference: string): Promise<VerifiedTransaction>;
  /** Refund part or all of a transaction (FR-15). */
  refund(reference: string, amountKobo: number, note: string): Promise<RefundResult>;
}

export type RefundResult = { providerRef: string; status: 'pending' | 'processed' | 'failed' };

/** Paystack unreachable, timed out, 5xx or returned something we can't parse (spec E18). */
export class PaystackUnavailableError extends AppError {
  constructor(detail: string) {
    super('PAYMENT_PROVIDER_DOWN', `Paystack unavailable: ${detail}`);
  }
}

/** Paystack answered with a 4xx / status:false (e.g. unknown reference, bad request). */
export class PaystackRejectedError extends AppError {
  constructor(public readonly httpStatus: number, detail: string) {
    super('PAYMENT_PROVIDER_REJECTED', `Paystack rejected the request (${httpStatus}): ${detail}`);
  }
}
