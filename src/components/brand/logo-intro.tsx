'use client';

import { useEffect, useRef } from 'react';
import { INTRO_SEEN_KEY } from '@/lib/intro';
import { Logo } from './logo';
import './logo-intro.css';

const FULL_MS = 1720;
const FADE_MS = 400;

/**
 * Opening animation: the logo builds itself, then flies into the header logo
 * ([data-logo-target]) while the overlay fades. Tap to skip. Plays once per visit.
 * Whether it plays is decided before paint by INTRO_BOOT_SCRIPT in the root layout.
 */
export function LogoIntro() {
  const overlay = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const mode = root.dataset.intro;
    const node = overlay.current;
    if (!mode || !node) return;

    node.querySelectorAll<SVGGElement>('[data-part="wordmark"] .logo__part').forEach((g, i) => {
      g.style.setProperty('--dx', `${(i - 3) * 70}px`);
      g.style.animationDelay = `${0.95 + i * 0.035}s`;
    });

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        sessionStorage.setItem(INTRO_SEEN_KEY, '1');
      } catch {}
      const logo = node.querySelector('svg');
      const target = document.querySelector('[data-logo-target]');
      const reduce = mode === 'fade';
      if (logo && target && !reduce) {
        const a = logo.getBoundingClientRect();
        const b = target.getBoundingClientRect();
        const dx = b.left + b.width / 2 - (a.left + a.width / 2);
        const dy = b.top + b.height / 2 - (a.top + a.height / 2);
        logo.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${b.width / a.width})` }], {
          duration: 560,
          easing: 'cubic-bezier(.65,0,.35,1)',
          fill: 'forwards',
        });
      }
      node
        .animate([{ backgroundColor: 'rgba(19,32,30,1)' }, { backgroundColor: 'rgba(19,32,30,0)' }], {
          duration: reduce ? 250 : 460,
          delay: reduce ? 0 : 90,
          easing: 'ease-out',
          fill: 'forwards',
        })
        .finished.finally(() => {
          delete root.dataset.intro;
        });
    };
    const timer = setTimeout(finish, mode === 'fade' ? FADE_MS : FULL_MS);
    node.addEventListener('click', finish);
    return () => {
      clearTimeout(timer);
      node.removeEventListener('click', finish);
    };
  }, []);

  return (
    <div ref={overlay} className="logo-intro" aria-hidden="true">
      <Logo size={240} title="" idPrefix="intro" />
    </div>
  );
}
