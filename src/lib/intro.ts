export const INTRO_SEEN_KEY = 'fk-intro-seen';
export type IntroMode = 'full' | 'fade' | 'none';

/** Decide how the opening logo animation plays (spec §2a): once per visit, fade if reduced motion. */
export function shouldPlayIntro(storage: Pick<Storage, 'getItem'>, reducedMotion: boolean): IntroMode {
  let seen = false;
  try {
    seen = storage.getItem(INTRO_SEEN_KEY) !== null;
  } catch {
    seen = false;
  }
  if (seen) return 'none';
  return reducedMotion ? 'fade' : 'full';
}

/**
 * Same decision as shouldPlayIntro, as an inline <head> script so the overlay is decided
 * before first paint (no flash for returning visitors, no flash of content for new ones).
 */
export const INTRO_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var s=null;try{s=sessionStorage.getItem('${INTRO_SEEN_KEY}')}catch(e){}if(s!==null)return;d.dataset.intro=matchMedia('(prefers-reduced-motion: reduce)').matches?'fade':'full'}catch(e){}})();`;
