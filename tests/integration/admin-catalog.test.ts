import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, test, vi } from 'vitest';

const tagged = vi.hoisted(() => [] as string[]);
vi.mock('next/cache', () => ({ updateTag: (t: string) => tagged.push(t), revalidateTag: () => {}, cacheLife: () => {}, cacheTag: () => {} }));

import { setSoldOut, upsertMenuItem } from '@/server/admin/catalog';
import { adminClient } from './clients';

const db = adminClient();
const tag = randomUUID().slice(0, 8);
afterAll(async () => {
  // Slug or name: a renamed test item keeps (or, before I9, lost) its zz-test slug.
  await db.from('menu_items').delete().or('slug.like.zz-test-%,name.like.Zz %');
});

describe('menu admin', () => {
  test('upsert generates the slug, stores kobo and refreshes the public menu', async () => {
    const r = await upsertMenuItem({ name: `Zz Test ${tag}`, description: 'test', priceKobo: 75000, isFeatured: false, sortOrder: 9999 });
    expect(r).toMatchObject({ ok: true });
    const { data } = await db.from('menu_items').select('slug, price_kobo, is_available').eq('slug', `zz-test-${tag}-moinmoin`).single();
    expect(data).toEqual({ slug: `zz-test-${tag}-moinmoin`, price_kobo: 75000, is_available: true });
    expect(tagged).toContain('menu');
  });

  test('setSoldOut toggles availability and refreshes the public menu', async () => {
    const { data: item } = await db.from('menu_items').select('id').eq('slug', `zz-test-${tag}-moinmoin`).single();
    tagged.length = 0;
    expect(await setSoldOut(item!.id, true)).toEqual({ ok: true });
    expect((await db.from('menu_items').select('is_available').eq('id', item!.id).single()).data!.is_available).toBe(false);
    expect(tagged).toEqual(['menu']);
  });

  test('a price of 0 is rejected', async () => {
    expect(await upsertMenuItem({ name: `Zz Test Free ${tag}`, description: '', priceKobo: 0, isFeatured: false, sortOrder: 9999 })).toMatchObject({ ok: false, error: 'INVALID' });
  });

  test('renaming an item keeps its web address (links and Google ranking survive)', async () => {
    const { data: item } = await db.from('menu_items').select('id, slug').eq('slug', `zz-test-${tag}-moinmoin`).single();
    const r = await upsertMenuItem({ id: item!.id, name: `Zz Renamed ${tag}`, description: 'test', priceKobo: 75000, isFeatured: false, sortOrder: 9999 });
    expect(r).toMatchObject({ ok: true });
    expect((await db.from('menu_items').select('slug').eq('id', item!.id).single()).data!.slug).toBe(item!.slug);
  });
});
