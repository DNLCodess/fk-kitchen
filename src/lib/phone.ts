/**
 * Normalise a Nigerian mobile number to E.164 (+234XXXXXXXXXX), or null if invalid.
 * Accepts 0805…, 805…, 234805…, +234 805…, +234 (0) 805…, with spaces/dashes.
 */
export function normalizeNigerianPhone(input: string): string | null {
  let s = input.trim().replace(/\(0\)/g, '');
  s = s.replace(/[^\d+]/g, '');
  if (s.startsWith('+')) s = s.slice(1);
  if (s.includes('+')) return null;

  let national: string;
  if (s.startsWith('234')) national = s.slice(3);
  else if (s.startsWith('0')) national = s.slice(1);
  else national = s;

  if (national.startsWith('0')) national = national.slice(1);
  if (!/^[789]\d{9}$/.test(national)) return null;
  return `+234${national}`;
}

/** '+2349059445993' → '0905 944 5993' */
export function formatPhoneForDisplay(e164: string): string {
  const local = `0${e164.replace(/^\+234/, '')}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

export function whatsappLink(e164: string, text?: string): string {
  const base = `https://wa.me/${e164.replace(/^\+/, '')}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
