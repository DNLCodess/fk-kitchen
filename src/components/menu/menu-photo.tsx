import Image from 'next/image';

/** Food photo, or a neutral placeholder until the client's real photos arrive. */
export function MenuPhoto({ src, alt, className, sizes }: { src: string | null; alt: string; className?: string; sizes: string }) {
  if (src) {
    return (
      <div className={`relative overflow-hidden bg-soft ${className ?? ''}`}>
        <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
      </div>
    );
  }
  return (
    <div className={`flex items-center justify-center bg-[#E9ECEA] text-[11px] text-ink-2 ${className ?? ''}`} role="img" aria-label={alt}>
      Photo
    </div>
  );
}
