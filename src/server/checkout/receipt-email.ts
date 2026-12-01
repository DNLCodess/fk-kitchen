/**
 * Paystack requires an email on every transaction (spec §3), but customers may skip it. Their
 * receipts then go to the kitchen's own inbox, plus-addressed per order, never to a domain we
 * don't control (receipts show order amounts).
 */
export function receiptEmail(customerEmail: string | null, orderRef: string, fallback: string): string {
  if (customerEmail) return customerEmail;
  const [local, domain] = fallback.split('@');
  return `${local}+${orderRef.toLowerCase()}@${domain}`;
}
