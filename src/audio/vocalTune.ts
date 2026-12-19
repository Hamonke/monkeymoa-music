// Vocal Tune: manual, per-note pitch shifts for audio clips. Pure DSP and helpers (no DOM), so the
// same code runs in the stretch worker, in the offline render and in the Node tests.
//
// Each shifted note is rendered on its own from a padded copy of the source (phase vocoder + resample,
// length preserved), then blended in with an equal-power crossfade inside the note's own edges. Nothing
// outside a shifted note is touched, and a tune with no nonzero shifts leaves the source bit-identical.
import type { TrackedNote } from '../analysis/pitchtrack';
import type { VocalTuneNote } from '../types';
import { processChannel } from './stretch';

export const VOCAL_TUNE_MAX_SEMITONES = 12;
/** Extra source on each side of a note so the phase vocoder is settled before the first crossfade. */
export const VOCAL_TUNE_PAD_SECONDS = 0.08;
/** Equal-power fade (inside the note's edges) between the original and the shifted note. */
export const VOCAL_TUNE_FADE_SECONDS = 0.012;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiNoteName(midi: number): string {
  const p = Math.round(Number.isFinite(midi) ? midi : 0);
  return `${NOTE_NAMES[((p % 12) + 12) % 12]}${Math.floor(p / 12) - 1}`;
}

export function clampVocalShift(semitones: number): number {
  const n = Number.isFinite(semitones) ? Math.round(semitones) : 0;
  return Math.max(-VOCAL_TUNE_MAX_SEMITONES, Math.min(VOCAL_TUNE_MAX_SEMITONES, n));
}

/** Keep only well-formed, serialisable notes (stored files may be hand-edited or from a newer build). */
export function normalizeVocalTune(notes: readonly VocalTuneNote[] | undefined | null): VocalTuneNote[] {
  if (!Array.isArray(notes)) return [];
  const out: VocalTuneNote[] = [];
  for (const n of notes) {
    if (!n || typeof n !== 'object') continue;
    const start = Number(n.start);
    const duration = Number(n.duration);
    const pitch = Number(n.pitch);
    if (![start, duration, pitch].every(Number.isFinite) || duration <= 0 || pitch < 0 || pitch > 127) continue;
    out.push({ start: Math.max(0, start), duration, pitch: Math.round(pitch), semitones: clampVocalShift(Number(n.semitones)) });
  }
  return out;
}

/** The notes that actually need a processed buffer (nonzero offset), in time order. */
export function activeTuneEdits(notes: readonly VocalTuneNote[] | undefined | null): VocalTuneNote[] {
  return normalizeVocalTune(notes)
    .filter((n) => n.semitones !== 0)
    .sort((a, b) => a.start - b.start || a.duration - b.duration);
}

export const hasVocalTuneEdits = (notes: readonly VocalTuneNote[] | undefined | null) => activeTuneEdits(notes).length > 0;

/**
 * Stable cache signature of the edits that affect audio (the detected base pitch and zero shifts do
 * not): (start, duration, semitones) per shifted note. Empty when the clip is untouched.
 */
export function tuneSignature(notes: readonly VocalTuneNote[] | undefined | null): string {
  return activeTuneEdits(notes)
    .map((n) => `${n.start.toFixed(4)}:${n.duration.toFixed(4)}:${n.semitones}`)
    .join(',');
}

/**
 * Apply per-note pitch shifts to one channel. Output has exactly the input's length and sample rate.
 * Samples outside shifted notes are copied bit-for-bit from the input.
 */
export function applyVocalTune(x: Float32Array, notes: readonly VocalTuneNote[] | undefined | null, sampleRate: number): Float32Array {
  const edits = activeTuneEdits(notes);
  if (!edits.length || !x.length || !Number.isFinite(sampleRate) || sampleRate <= 0) return x.slice();
  const n = x.length;
  // Start from the source: a sample's value is replaced only where a note's envelope is nonzero.
  const out = x.slice();
  // Sum of squared equal-power envelopes. For one layer: originalGain² + envelope² = 1.
  const power = new Float32Array(n);
  const pad = Math.round(sampleRate * VOCAL_TUNE_PAD_SECONDS);
  const fadeNominal = Math.max(1, Math.round(sampleRate * VOCAL_TUNE_FADE_SECONDS));
  for (const note of edits) {
    const s = Math.max(0, Math.min(n, Math.round(note.start * sampleRate)));
    const e = Math.max(s, Math.min(n, Math.round((note.start + note.duration) * sampleRate)));
    if (e - s < 2) continue;
    const a = Math.max(0, s - pad);
    const b = Math.min(n, e + pad);
    let processed: Float32Array;
    try {
      processed = processChannel(x.slice(a, b), 1, note.semitones, sampleRate);
    } catch {
      // One note the vocoder cannot render must not take the whole clip (or playback) down.
      continue;
    }
    const fade = Math.max(1, Math.min(fadeNominal, Math.floor((e - s) / 2)));
    for (let i = s; i < e; i++) {
      // Equal-power (sin/cos) fade from the original into the shifted note and back out again.
      // The +0.5 makes the ramp symmetric between samples: ~0 at both outer edges, 1 in the middle.
      const t = Math.min(1, (i - s + 0.5) / fade, (e - i - 0.5) / fade);
      const w = Math.sin((Math.PI / 2) * Math.max(0, t));
      const j = i - a;
      if (j < 0 || j >= processed.length) continue;
      out[i] += processed[j] * w;
      power[i] += w * w;
    }
  }
  for (let i = 0; i < n; i++) {
    if (power[i] > 0) {
      const originalGain = Math.sqrt(Math.max(0, 1 - Math.min(1, power[i])));
      // `out` is source + Σ(w·shifted); swap the source part for source × originalGain.
      out[i] -= x[i] * (1 - originalGain);
    }
  }
  return out;
}

/** Vocal Tune first, then the existing clip stretch / global pitch (transposition and semitones). */
export function processTunedChannel(
  x: Float32Array,
  factor: number,
  semitones: number,
  notes: readonly VocalTuneNote[] | undefined | null,
  sampleRate: number,
): Float32Array {
  const tuned = hasVocalTuneEdits(notes) ? applyVocalTune(x, notes, sampleRate) : x;
  return processChannel(tuned, factor, semitones, sampleRate);
}

/**
 * Detected notes (YIN/segmentNotes output) → stored Vocal Tune notes. On re-analysis, old pitch
 * offsets carry over to notes that still match in time (and ideally pitch).
 */
export function vocalTuneFromTracked(
  tracked: readonly TrackedNote[],
  sampleDuration: number,
  previous?: readonly VocalTuneNote[] | null,
): VocalTuneNote[] {
  const pool = normalizeVocalTune(previous).map((note) => ({ ...note, used: false }));
  const out: VocalTuneNote[] = [];
  const duration = Math.max(0, Number.isFinite(sampleDuration) ? sampleDuration : 0);
  for (const t of tracked) {
    const rawStart = Number(t.start);
    const rawDuration = Number(t.duration);
    const rawPitch = Number(t.pitch);
    if (![rawStart, rawDuration, rawPitch].every(Number.isFinite) || rawDuration <= 0) continue;
    const start = Math.max(0, Math.min(duration, rawStart));
    const end = Math.max(start, Math.min(duration, rawStart + rawDuration));
    if (end - start < 0.03) continue;
    const pitch = Math.max(0, Math.min(127, Math.round(rawPitch)));
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (p.used) continue;
      const overlap = Math.max(0, Math.min(end, p.start + p.duration) - Math.max(start, p.start));
      const shorter = Math.max(1e-6, Math.min(end - start, p.duration));
      const samePitch = Math.round(p.pitch) === pitch;
      const closeStart = Math.abs(p.start - start) <= 0.08;
      if (!closeStart && !(samePitch && Math.abs(p.start - start) <= 0.25) && overlap < 0.5 * shorter) continue;
      const score = overlap / shorter + (samePitch ? 1 : 0) - Math.abs(p.start - start) * 2;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    const semitones = best >= 0 ? clampVocalShift(pool[best].semitones) : 0;
    if (best >= 0) pool[best].used = true;
    out.push({ start: +start.toFixed(4), duration: +(end - start).toFixed(4), pitch, semitones });
  }
  return out;
}
