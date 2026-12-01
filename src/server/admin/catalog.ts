import 'server-only';
import { updateTag } from 'next/cache';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { MENU_TAG } from '@/server/catalog/menu';
import { canUnfeature, menuSlug, validatePhoto } from './catalog-rules';

const ItemInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(60),
  slug: z.string().regex(/^[a-z0-9-]+-moinmoin$/).optional(),
  description: z.string().trim().max(300),
  priceKobo: z.number().int().positive(),
  badge: z.string().trim().max(30).nullish(),
  isFeatured: z.boolean(),
  sortOrder: z.number().int().min(0).max(10_000),
  seoTitle: z.string().trim().max(70).nullish(),
  seoDescription: z.string().trim().max(160).nullish(),
  imageAlt: z.string().trim().max(150).nullish(),
});
export type ItemInput = z.input<typeof ItemInput>;
type Result = { ok: true; id: string } | { ok: false; error: 'INVALID' | 'LAST_FEATURED' | 'SLUG_TAKEN'; fields?: string[] };

const blankToNull = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

/** Add or edit a menu item (FR-29, FR-43). The public menu updates straight away. */
export async function upsertMenuItem(raw: ItemInput): Promise<Result> {
  const parsed = ItemInput.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'INVALID', fields: parsed.error.issues.map((i) => i.path.join('.')) };
  const input = parsed.data;
  const db = createAdminClient();

  if (input.id && !input.isFeatured) {
    const { data: featured } = await db.from('menu_items').select('id').eq('is_featured', true);
    if (!canUnfeature(input.id, (featured ?? []).map((f) => f.id))) return { ok: false, error: 'LAST_FEATURED' };
  }

  const row = {
    name: input.name,
    description: blankToNull(input.description),
    price_kobo: input.priceKobo,
    badge: blankToNull(input.badge),
    is_featured: input.isFeatured,
    sort_order: input.sortOrder,
    seo_title: blankToNull(input.seoTitle),
    seo_description: blankToNull(input.seoDescription),
    image_alt: blankToNull(input.imageAlt),
  };
  // An item keeps its web address when renamed (links and Google ranking, FR-43); only a new
  // item, or an explicit slug, sets it.
  const { data, error } = input.id
    ? await db.from('menu_items').update(input.slug ? { ...row, slug: input.slug } : row).eq('id', input.id).select('id').single()
    : await db.from('menu_items').insert({ ...row, slug: input.slug ?? menuSlug(input.name) }).select('id').single();
  if (error) return error.code === '23505' ? { ok: false, error: 'SLUG_TAKEN' } : { ok: false, error: 'INVALID' };
  updateTag(MENU_TAG);
  return { ok: true, id: data.id };
}

/** One tap: sold out today (stays visible as Sold out, FR-1) or back on. */
export async function setSoldOut(id: string, soldOut: boolean): Promise<{ ok: boolean }> {
  const { error } = await createAdminClient().from('menu_items').update({ is_available: !soldOut }).eq('id', id);
  if (error) return { ok: false };
  updateTag(MENU_TAG);
  return { ok: true };
}

/** Upload a photo to the public menu-photos bucket and point the item at it. */
export async function uploadMenuPhoto(id: string, file: File): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const problem = validatePhoto(file);
  if (problem) return { ok: false, error: problem };
  const db = createAdminClient();
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${id}/${Date.now()}.${ext}`;
  const { error } = await db.storage.from('menu-photos').upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { ok: false, error: 'The upload failed. Try again.' };
  const url = db.storage.from('menu-photos').getPublicUrl(path).data.publicUrl;
  await db.from('menu_items').update({ image_path: url }).eq('id', id);
  updateTag(MENU_TAG);
  return { ok: true, url };
}
