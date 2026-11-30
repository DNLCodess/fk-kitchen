import { describe, expect, test } from 'vitest';
import { hashTrackingToken, newOrderRef, newTrackingToken } from '@/server/security/tokens';
import { clientIp } from '@/server/security/request';

describe('tracking tokens', () => {
  test('are 43-char base64url and unique', () => {
    const a = newTrackingToken();
    const b = newTrackingToken();
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
  });
  test('hash is reproducible from the token', () => {
    const t = newTrackingToken();
    expect(hashTrackingToken(t.token)).toBe(t.hash);
  });
});

describe('order refs', () => {
  test('match FK- plus 4 unambiguous characters', () => {
    expect(newOrderRef()).toMatch(/^FK-[2-9A-HJKMNP-Z]{4}$/);
  });
  test('are deterministic for a fixed random source', () => {
    const rand = (n: number) => new Uint8Array(n).fill(7);
    expect(newOrderRef(rand)).toBe(newOrderRef(rand));
  });
  test('never use 0, 1, I, L or O', () => {
    for (let i = 0; i < 10_000; i++) expect(newOrderRef()).not.toMatch(/[01ILO]/);
  });
});

describe('clientIp', () => {
  test('prefers the platform-set x-real-ip over anything the client sent', () => {
    expect(clientIp(new Headers({ 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '1.2.3.4' }))).toBe('9.9.9.9');
  });
  test('otherwise uses the right-most x-forwarded-for entry (added by the proxy), not the spoofable left-most', () => {
    expect(clientIp(new Headers({ 'x-forwarded-for': 'spoofed.1.1.1, 5.6.7.8' }))).toBe('5.6.7.8');
  });
  test('falls back to unknown', () => {
    expect(clientIp(new Headers())).toBe('unknown');
  });
});
