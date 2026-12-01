'use client';

let ctx: AudioContext | null = null;

/** Unlock audio from a user gesture ("Start shift"); browsers block sound until then (E32). */
export async function unlockAudio(): Promise<void> {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') await ctx.resume();
}

/** A loud two-tone chime, generated (no file to load). */
export function playChime(): void {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const [i, freq] of [880, 1320, 880, 1320].entries()) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + i * 0.22);
    gain.gain.exponentialRampToValueAtTime(0.9, now + i * 0.22 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.22 + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + i * 0.22);
    osc.stop(now + i * 0.22 + 0.21);
  }
  navigator.vibrate?.([300, 150, 300]);
}
