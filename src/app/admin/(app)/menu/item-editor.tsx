'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { MenuItemForm, type MenuItemValues } from '@/components/admin/menu-item-form';
import { saveItemAction, uploadPhotoAction } from './actions';

const ERRORS: Record<string, string> = {
  LAST_FEATURED: 'Choose another best seller first. The menu always shows one.',
  SLUG_TAKEN: 'There is already an item with that name.',
  INVALID: 'Check the details and try again.',
  UNAUTHORIZED: 'Your session ended. Sign in again.',
};

export function ItemEditor({ id, initial, imagePath }: { id?: string; initial?: Partial<MenuItemValues>; imagePath?: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);
  return (
    <>
      {id && (
        <form
          className="mb-6 space-y-3 rounded-2xl border-[1.5px] border-line p-4"
          action={(form) =>
            start(async () => {
              try {
                const r = await uploadPhotoAction(id, form);
                setPhotoMsg(r.ok ? 'Photo updated.' : 'error' in r ? String(r.error) : 'Upload failed.');
                router.refresh();
              } catch {
                // e.g. the request was too large or the connection dropped: say so, keep the page.
                setPhotoMsg("The photo didn't upload. Use one under 4 MB and try again.");
              }
            })
          }
        >
          <p className="text-[17px] font-semibold">Photo</p>
          {imagePath ? <p className="text-[15px] text-[var(--owner-ink-2)]">A photo is set. Upload a new one to replace it.</p> : <p className="text-[15px] text-[var(--owner-ink-2)]">No photo yet.</p>}
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-[16px]" />
          <button type="submit" disabled={pending} className="h-12 w-full rounded-xl border-[1.5px] border-forest text-[16px] font-semibold whitespace-nowrap text-forest">
            Upload photo
          </button>
          {photoMsg && <p role="status" className="text-[16px]">{photoMsg}</p>}
        </form>
      )}
      <MenuItemForm
        initial={initial}
        busy={pending}
        error={error}
        onSubmit={(v) =>
          start(async () => {
            const r = await saveItemAction({ id, ...v, badge: v.isFeatured ? v.badge || 'Best Seller' : v.badge });
            if (r.ok) return router.push('/admin/menu');
            setError(ERRORS[r.error] ?? ERRORS.INVALID);
          })
        }
      />
    </>
  );
}
