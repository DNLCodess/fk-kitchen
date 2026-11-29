import { describe, expect, test } from 'vitest';
import { formatPhoneForDisplay, normalizeNigerianPhone, whatsappLink } from '@/lib/phone';

describe('normalizeNigerianPhone', () => {
  test.each([
    '09059445993',
    '0905 944 5993',
    '0905-944-5993',
    '+2349059445993',
    '2349059445993',
    '+234 905 944 5993',
    '+234 (0) 905 944 5993',
    '  09059445993 ',
    '9059445993',
  ])('normalises %j', (input) => {
    expect(normalizeNigerianPhone(input)).toBe('+2349059445993');
  });

  test.each(['12345', '0905944599', '+12025550123', '06059445993', ''])('rejects %j', (input) => {
    expect(normalizeNigerianPhone(input)).toBeNull();
  });
});

test('formats for display', () => {
  expect(formatPhoneForDisplay('+2349059445993')).toBe('0905 944 5993');
});

test('builds a WhatsApp link', () => {
  expect(whatsappLink('+2349059445993', 'Hi')).toBe('https://wa.me/2349059445993?text=Hi');
  expect(whatsappLink('+2349059445993')).toBe('https://wa.me/2349059445993');
});
