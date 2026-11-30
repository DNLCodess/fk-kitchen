import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, test } from 'vitest';
import { rateLimit } from '@/server/security/rate-limit';
import { adminClient } from './clients';

const prefix = `rl-test-${randomUUID()}`;
afterAll(async () => {
  await adminClient().from('rate_limits').delete().like('key', `${prefix}%`);
});

describe('rateLimit', () => {
  test('allows up to the limit, then denies with a retry time', async () => {
    const key = `${prefix}-seq`;
    for (let i = 0; i < 3; i++) expect((await rateLimit(key, 3, 60)).ok).toBe(true);
    const denied = await rateLimit(key, 3, 60);
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(denied.retryAfterSec).toBeLessThanOrEqual(60);
  });

  test('is atomic under concurrency', async () => {
    const key = `${prefix}-par`;
    const results = await Promise.all(Array.from({ length: 5 }, () => rateLimit(key, 3, 60)));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
  });
});
