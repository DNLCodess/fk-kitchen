'use server';

import { setSoldOut, upsertMenuItem, uploadMenuPhoto, type ItemInput } from '@/server/admin/catalog';
import { withOwner } from '@/server/auth/owner';

export const setSoldOutAction = withOwner(async (_o, id: string, soldOut: boolean) => setSoldOut(id, soldOut));
export const saveItemAction = withOwner(async (_o, input: ItemInput) => upsertMenuItem(input));
export const uploadPhotoAction = withOwner(async (_o, id: string, form: FormData) => {
  const file = form.get('photo');
  if (!(file instanceof File) || file.size === 0) return { ok: false as const, error: 'Choose a photo first.' };
  return uploadMenuPhoto(id, file);
});
