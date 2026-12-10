/**
 * The squeak of a rubber duck: the sound of an AI agent waiting for the
 * user's permission.
 *
 * It is made here, note by note, with the Web Audio API: no recording of
 * anyone's, nothing to download. A rubber duck squeaks when air goes
 * through its reed: a reedy tone that rises fast and falls back, with a
 * small wobble. Two short squeaks, the second a little lower and softer,
 * like a duck pressed and let go. It is gentle on purpose: half a second,
 * quiet, never repeated for the same request.
 */

let context: AudioContext | null = null;

/** The audio context, made on first use and woken if the web view paused it. */
function audio(): AudioContext | null {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    // No sound on this system: the number on the tabs still tells.
    return null;
  }
}

/**
 * Web views may keep sound off until the user has pressed a key or
 * clicked. The first key press or click wakes it, so the first squeak is
 * heard even if it comes while the user looks elsewhere.
 */
export function primeDuckSound(): void {
  const wake = () => {
    audio();
    window.removeEventListener('keydown', wake, true);
    window.removeEventListener('pointerdown', wake, true);
  };
  window.addEventListener('keydown', wake, true);
  window.addEventListener('pointerdown', wake, true);
}

/** One squeak starting at `start`, of `volume` (0 to 1), its pitch times `pitch`. */
function squeak(ctx: AudioContext, start: number, volume: number, pitch: number): void {
  const length = 0.17;
  const end = start + length;
  // The reed: a bright tone that rises and falls back.
  const reed = ctx.createOscillator();
  reed.type = 'sawtooth';
  reed.frequency.setValueAtTime(950 * pitch, start);
  reed.frequency.linearRampToValueAtTime(1450 * pitch, start + length * 0.35);
  reed.frequency.linearRampToValueAtTime(1150 * pitch, end);
  // The rubber: a fast, small wobble of the pitch.
  const wobble = ctx.createOscillator();
  wobble.frequency.value = 38;
  const wobbleDepth = ctx.createGain();
  wobbleDepth.gain.value = 40 * pitch;
  wobble.connect(wobbleDepth).connect(reed.frequency);
  // The body of the duck: a nasal colour around 1.8 kHz, the harsh top cut.
  const body = ctx.createBiquadFilter();
  body.type = 'bandpass';
  body.frequency.value = 1800;
  body.Q.value = 2.5;
  const soft = ctx.createBiquadFilter();
  soft.type = 'lowpass';
  soft.frequency.value = 4000;
  // A quick start and a gentle end: no click.
  const level = ctx.createGain();
  level.gain.setValueAtTime(0.0001, start);
  level.gain.exponentialRampToValueAtTime(0.35 * volume, start + 0.02);
  level.gain.exponentialRampToValueAtTime(0.2 * volume, start + length * 0.6);
  level.gain.exponentialRampToValueAtTime(0.0001, end);
  reed.connect(body).connect(soft).connect(level).connect(ctx.destination);
  for (const source of [reed, wobble]) {
    source.start(start);
    source.stop(end + 0.02);
  }
}

/** Squeaks once (two short squeaks), at `volume` from 0 to 1. */
export function playDuckSqueak(volume: number): void {
  const level = Math.min(1, Math.max(0, volume));
  if (level === 0) return;
  const ctx = audio();
  if (!ctx) return;
  const now = ctx.currentTime + 0.02;
  squeak(ctx, now, level, 1);
  squeak(ctx, now + 0.24, level * 0.85, 0.92);
}
