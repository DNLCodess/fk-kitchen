import type { AlertMessage, AlertSender } from './sender';

/** Resend's HTTP API (resend/resend-openapi: POST https://api.resend.com/emails). */
export class ResendSender implements AlertSender {
  constructor(
    private readonly cfg: { apiKey: string; from: string; to: string },
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(m: AlertMessage): Promise<void> {
    const res = await this.fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.cfg.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': m.key },
      body: JSON.stringify({ from: this.cfg.from, to: [this.cfg.to], subject: m.subject, text: m.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend rejected the alert (HTTP ${res.status})`);
  }
}
