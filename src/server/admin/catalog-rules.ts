/** '/menu/egg-and-fish-moinmoin' style slugs (spec §2b). */
export function menuSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\bmoinmoin\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base}-moinmoin`;
}

/** The menu must always keep a best seller (FR-3): the last featured item can't be un-featured. */
export function canUnfeature(itemId: string, featuredIds: string[]): boolean {
  return !(featuredIds.length === 1 && featuredIds[0] === itemId);
}

export const PHOTO_MAX_BYTES = 4 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** null when the photo is acceptable, otherwise the message to show. */
export function validatePhoto(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'Use a JPEG, PNG or WebP photo.';
  if (file.size > PHOTO_MAX_BYTES) return 'That photo is too large. Use one under 4 MB.';
  return null;
}
