/**
 * The squeak of a rubber duck: the sound of an AI agent waiting for the
 * user's permission.
 *
 * It is made here, note by note, with the Web Audio API: no recording of
 * anyone's, nothing to download. A rubber duck squeaks when air goes
 * through its reed: a reedy tone that rises fast and falls back, with a
 * small wobble. Three short squeaks, each a little lower, like a duck
 * pressed and let go.
 *
 * It has to be heard over music: its energy sits where the ear is most
 * sensitive (2 to 4 kHz), two layers make it bright, and a compressor
 * makes it loud without clipping. Never repeated for the same request.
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

/**
 * How loud a volume from 0 to 1 sounds. A square root: 0.5 of the
 * configuration is already clearly heard, and the low end stays usable.
 */
export function loudness(volume: number): number {
  return Math.sqrt(Math.min(1, Math.max(0, volume)));
}

/** One squeak starting at `start` into `out`, at `level`, its pitch times `pitch`. */
function squeak(
  ctx: AudioContext,
  out: AudioNode,
  start: number,
  level: number,
  pitch: number,
): void {
  const length = 0.16;
  const end = start + length;
  // The reed: a bright tone that rises fast and falls back.
  const reed = ctx.createOscillator();
  reed.type = 'sawtooth';
  reed.frequency.setValueAtTime(1100 * pitch, start);
  reed.frequency.linearRampToValueAtTime(1650 * pitch, start + length * 0.3);
  reed.frequency.linearRampToValueAtTime(1300 * pitch, end);
  // Its edge: the same tone an octave up, square, a little of it.
  const edge = ctx.createOscillator();
  edge.type = 'square';
  edge.frequency.setValueAtTime(2200 * pitch, start);
  edge.frequency.linearRampToValueAtTime(3300 * pitch, start + length * 0.3);
  edge.frequency.linearRampToValueAtTime(2600 * pitch, end);
  const edgeLevel = ctx.createGain();
  edgeLevel.gain.value = 0.25;
  // The rubber: a fast, small wobble of the pitch.
  const wobble = ctx.createOscillator();
  wobble.frequency.value = 38;
  const wobbleDepth = ctx.createGain();
  wobbleDepth.gain.value = 45 * pitch;
  wobble.connect(wobbleDepth);
  wobbleDepth.connect(reed.frequency);
  wobbleDepth.connect(edge.frequency);
  // The body of the duck: a wide nasal colour around 2.4 kHz.
  const body = ctx.createBiquadFilter();
  body.type = 'bandpass';
  body.frequency.value = 2400;
  body.Q.value = 1;
  // A quick start and a short end: no click.
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(0.9 * level, start + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.6 * level, start + length * 0.65);
  envelope.gain.exponentialRampToValueAtTime(0.0001, end);
  reed.connect(body);
  edge.connect(edgeLevel).connect(body);
  body.connect(envelope).connect(out);
  for (const source of [reed, edge, wobble]) {
    source.start(start);
    source.stop(end + 0.02);
  }
}

/** Squeaks once (three short squeaks), at `volume` from 0 to 1. */
export function playDuckSqueak(volume: number): void {
  const level = loudness(volume);
  if (level === 0) return;
  const ctx = audio();
  if (!ctx) return;
  // Loud without clipping: the peaks are pressed, the rest comes up.
  const press = ctx.createDynamicsCompressor();
  press.threshold.value = -20;
  press.knee.value = 6;
  press.ratio.value = 8;
  press.attack.value = 0.002;
  press.release.value = 0.12;
  const makeUp = ctx.createGain();
  makeUp.gain.value = 1.8;
  press.connect(makeUp).connect(ctx.destination);
  const now = ctx.currentTime + 0.02;
  squeak(ctx, press, now, level, 1);
  squeak(ctx, press, now + 0.22, level, 0.94);
  squeak(ctx, press, now + 0.44, level * 0.9, 0.88);
  // The nodes go once the last squeak ends.
  window.setTimeout(() => {
    press.disconnect();
    makeUp.disconnect();
  }, 1200);
}
