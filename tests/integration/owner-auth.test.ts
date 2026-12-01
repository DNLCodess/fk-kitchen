import { afterAll, expect, test } from 'vitest';
import { ownerFromUserId } from '@/server/auth/owner';
import { deleteTestUsers, ownerClient } from './clients';

afterAll(deleteTestUsers);

test('an active kitchen admin is recognised with their name', async () => {
  const o = await ownerClient();
  try {
    expect(await ownerFromUserId(o.userId)).toEqual({ userId: o.userId, name: 'Test Owner' });
  } finally {
    await o.cleanup();
  }
});

test('a signed-in user who is not an admin is not an owner', async () => {
  const u = await ownerClient({ admin: false });
  try {
    expect(await ownerFromUserId(u.userId)).toBeNull();
  } finally {
    await u.cleanup();
  }
});
