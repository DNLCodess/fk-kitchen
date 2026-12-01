export type AlertMessage = { subject: string; text: string; /** Idempotency key: the same alert is never emailed twice. */ key: string };
export interface AlertSender {
  send(m: AlertMessage): Promise<void>;
}
