import { Leaf } from '@/components/brand/leaf';

export function EmptyCart({ onBrowse }: { onBrowse: () => void }) {
  return (
    <div className="flex flex-col items-center px-6 py-8 text-center">
      <Leaf variant="real" size={110} />
      <h2 className="mt-5 mb-1.5 text-2xl">Your cart is empty</h2>
      <p className="mb-5 max-w-60 text-sm text-ink-2">Pick a moinmoin from the menu and it shows up here.</p>
      <button type="button" onClick={onBrowse} className="h-12 rounded-xl bg-forest px-5 text-[15px] font-semibold text-white">
        See the menu
      </button>
    </div>
  );
}
