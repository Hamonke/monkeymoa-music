import { describe, expect, it } from 'vitest';
import { audioToNotes } from '../analysis/pitchtrack';
import { migrate } from '../migrations';
import type { AudioClip, Project, VocalTuneNote } from '../types';
import { needsProcessing, processingOf } from './processed';
import { processChannel } from './stretch';
import {
  applyVocalTune,
  clampVocalShift,
  hasVocalTuneEdits,
  midiNoteName,
  processTunedChannel,
  tuneSignature,
  VOCAL_TUNE_MAX_SEMITONES,
  vocalTuneFromTracked,
} from './vocalTune';

const SR = 44100;

/** A soft-edged sine (like a steady sung vowel: clear pitch, no clicks at its edges). */
function tone(freq: number, seconds: number, amp = 0.5): Float32Array {
  const n = Math.round(seconds * SR);
  const x = new Float32Array(n);
  const fade = Math.round(SR * 0.012);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - 1 - i) / fade);
    x[i] = amp * env * Math.sin((2 * Math.PI * freq * i) / SR);
  }
  return x;
}

function concat(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** A three-note "sung" phrase: A3 (220 Hz), a pause, E4 (329.63 Hz), a pause, C4 (261.63 Hz). */
const PHRASE = concat([
  tone(220, 0.8),
  new Float32Array(Math.round(0.2 * SR)),
  tone(329.63, 0.8),
  new Float32Array(Math.round(0.2 * SR)),
  tone(261.63, 0.8),
]);
const PITCHES = [57, 64, 60];

/** Energy of one frequency in a time window (DFT at a single bin). */
function energyAt(x: Float32Array, fromSec: number, toSec: number, freq: number): number {
  const a = Math.max(0, Math.floor(fromSec * SR));
  const b = Math.min(x.length, Math.ceil(toSec * SR));
  let re = 0;
  let im = 0;
  for (let i = a; i < b; i++) {
    const ph = (2 * Math.PI * freq * i) / SR;
    re += x[i] * Math.cos(ph);
    im += x[i] * Math.sin(ph);
  }
  const n = Math.max(1, b - a);
  return (re * re + im * im) / (n * n);
}

function edit(notes: readonly VocalTuneNote[], index: number, semitones: number): VocalTuneNote[] {
  return notes.map((n, i) => ({ ...n, semitones: i === index ? semitones : 0 }));
}

describe('Vocal Tune helpers', () => {
  it('names MIDI pitches and clamps offsets to ±12 semitones', () => {
    expect(midiNoteName(69)).toBe('A4');
    expect(midiNoteName(60)).toBe('C4');
    expect(midiNoteName(61)).toBe('C#4');
    expect(midiNoteName(59)).toBe('B3');
    expect(clampVocalShift(20)).toBe(VOCAL_TUNE_MAX_SEMITONES);
    expect(clampVocalShift(-99)).toBe(-VOCAL_TUNE_MAX_SEMITONES);
    expect(clampVocalShift(1.6)).toBe(2);
    expect(clampVocalShift(NaN)).toBe(0);
  });

  it('keeps the analysis signature tied only to edits that change audio', () => {
    const notes: VocalTuneNote[] = [
      { start: 0.1, duration: 0.4, pitch: 60, semitones: 2 },
      { start: 0.7, duration: 0.4, pitch: 64, semitones: 0 },
    ];
    expect(tuneSignature(notes)).not.toBe('');
    expect(tuneSignature(notes.map((n) => ({ ...n, semitones: 0 })))).toBe('');
    expect(tuneSignature(notes.map((n) => ({ ...n, semitones: n.semitones + 1 })))).not.toBe(tuneSignature(notes));
    expect(hasVocalTuneEdits(notes)).toBe(true);
    expect(hasVocalTuneEdits([{ ...notes[0], semitones: 0 }])).toBe(false);
  });
});

describe('Vocal Tune engine', () => {
  it('finds the notes of a synthesized sung phrase with the existing YIN tracker', () => {
    const notes = audioToNotes(PHRASE, SR);
    expect(notes.length).toBe(3);
    expect(notes.map((n) => n.pitch)).toEqual(PITCHES);
    // Notes are positioned in source time, in order, with plausible lengths.
    for (let i = 0; i < notes.length; i++) {
      expect(notes[i].start).toBeGreaterThanOrEqual(Math.max(0, i * 0.8 + i * 0.2 - 0.15));
      expect(notes[i].start).toBeLessThan(i * 1.0 + 0.15);
      expect(notes[i].duration).toBeGreaterThan(0.5);
      expect(notes[i].duration).toBeLessThan(0.95);
    }
  });

  it('a tune with zero offsets is a bit-identical copy and needs no processing', () => {
    const detected = audioToNotes(PHRASE, SR);
    const rounded: VocalTuneNote[] = detected.map((n) => ({ start: n.start, duration: n.duration, pitch: n.pitch, semitones: 0 }));
    const y = applyVocalTune(PHRASE, rounded, SR);
    expect(y.length).toBe(PHRASE.length);
    expect(y).not.toBe(PHRASE);
    let equal = true;
    for (let i = 0; i < PHRASE.length; i++) if (y[i] !== PHRASE[i]) equal = false;
    expect(equal).toBe(true);
    const clip: AudioClip = { sampleId: 's', offset: 0, gain: 1, vocalTune: rounded };
    expect(needsProcessing(clip, 120)).toBe(false);
    expect(processingOf(clip, 120)).toEqual({ factor: 1, semitones: 0 });
  });

  it('turning one note up by 3 semitones moves only that note, keeping length and loudness', () => {
    const detected = audioToNotes(PHRASE, SR);
    const notes: VocalTuneNote[] = detected.map((n) => ({ start: n.start, duration: n.duration, pitch: n.pitch, semitones: 0 }));
    const edited = edit(notes, 0, 3); // A3 (220 Hz) → C4 (261.63 Hz); the other two notes stay at 0
    expect(needsProcessing({ sampleId: 's', offset: 0, gain: 1, vocalTune: edited }, 120)).toBe(true);
    const y = applyVocalTune(PHRASE, edited, SR);
    expect(y.length).toBe(PHRASE.length);

    // The first note's energy moves from 220 Hz to C4 (261.63 Hz).
    const a = notes[0].start + 0.16;
    const b = notes[0].start + notes[0].duration - 0.16;
    expect(energyAt(y, a, b, 261.63)).toBeGreaterThan(energyAt(PHRASE, a, b, 261.63) * 8);
    expect(energyAt(y, a, b, 220)).toBeLessThan(energyAt(PHRASE, a, b, 220) * 0.15);
    // Energy stays comparable to the source note (no fading or gain jump).
    const before = energyAt(PHRASE, a, b, 220);
    const after = energyAt(y, a, b, 261.63);
    expect(after / before).toBeGreaterThan(0.5);
    expect(after / before).toBeLessThan(2);

    // Every sample outside the first note (including the other two notes) is bit-identical.
    const s = Math.round(notes[0].start * SR);
    const e = Math.round((notes[0].start + notes[0].duration) * SR);
    for (let i = 0; i < s; i++) if (y[i] !== PHRASE[i]) throw new Error(`changed sample before the note at ${i}`);
    for (let i = e; i < PHRASE.length; i++) if (y[i] !== PHRASE[i]) throw new Error(`changed sample after the note at ${i}`);
    // The crossfade starts and ends at the original signal: no step at the note edges.
    expect(Math.abs(y[s] - PHRASE[s])).toBeLessThan(1e-3);
    expect(Math.abs(y[e - 1] - PHRASE[e - 1])).toBeLessThan(1e-3);
    // A shifted sine's largest sample step stays small (no clicks).
    let maxStep = 0;
    for (let i = 1; i < y.length; i++) maxStep = Math.max(maxStep, Math.abs(y[i] - y[i - 1]));
    expect(maxStep).toBeLessThan(0.08);

    // The same detector now hears the first note a minor third higher; the rest still read as before.
    const reDetected = audioToNotes(y, SR);
    expect(reDetected.length).toBe(3);
    expect(reDetected[0].pitch).toBe(60);
    expect(reDetected[1].pitch).toBe(64);
    expect(reDetected[2].pitch).toBe(60);
  });

  it('also shifts a note down, and clamps an edit to ±12 semitones', () => {
    const detected = audioToNotes(PHRASE, SR);
    const notes: VocalTuneNote[] = detected.map((n) => ({ start: n.start, duration: n.duration, pitch: n.pitch, semitones: 0 }));
    const y = applyVocalTune(PHRASE, edit(notes, 1, -5), SR); // E4 → B3 (246.94 Hz)
    const a = notes[1].start + 0.16;
    const b = notes[1].start + notes[1].duration - 0.16;
    expect(energyAt(y, a, b, 246.94)).toBeGreaterThan(energyAt(PHRASE, a, b, 246.94) * 8);
    expect(energyAt(PHRASE, a, b, 329.63)).toBeGreaterThan(energyAt(y, a, b, 329.63) * 5);
    // The detector confirms the lowered note.
    expect(audioToNotes(y, SR)[1].pitch).toBe(59);

    // A hand-edited offset of +99 is clamped to +12 (A3 → A4, 440 Hz), not trusted.
    const loud = edit(notes, 0, 99);
    expect(loud[0].semitones).toBe(99); // the stored data itself is only normalized on read
    const c = applyVocalTune(PHRASE, loud, SR);
    const a0 = notes[0].start + 0.16;
    const b0 = notes[0].start + notes[0].duration - 0.16;
    expect(energyAt(c, a0, b0, 440)).toBeGreaterThan(energyAt(PHRASE, a0, b0, 440) * 8);
    expect(energyAt(c, a0, b0, 880)).toBeLessThan(energyAt(c, a0, b0, 440) * 0.2);
  });

  it('combines Vocal Tune with the existing stretch and global pitch pipeline without changing its length', () => {
    const detected = audioToNotes(PHRASE, SR);
    const notes: VocalTuneNote[] = detected.map((n) => ({ start: n.start, duration: n.duration, pitch: n.pitch, semitones: 0 }));
    const edited = edit(notes, 0, 2);
    const y = processTunedChannel(PHRASE, 1.2, 1, edited, SR);
    expect(Math.abs(y.length - Math.round(PHRASE.length * 1.2))).toBeLessThanOrEqual(1);
    // With no edits, the exact same result as the original clip processing.
    const plain = processChannel(PHRASE, 1.2, 1, SR);
    const viaTune = processTunedChannel(PHRASE, 1.2, 1, notes, SR);
    expect(viaTune.length).toBe(plain.length);
    for (let i = 0; i < plain.length; i += 101) expect(viaTune[i]).toBe(plain[i]);
  });

  it('carries matching offsets through a re-analysis and leaves new notes at 0', () => {
    const previous: VocalTuneNote[] = [
      { start: 0.12, duration: 0.4, pitch: 60, semitones: 2 },
      { start: 0.62, duration: 0.3, pitch: 64, semitones: -1 },
    ];
    const tracked = [
      { start: 0.13, duration: 0.38, pitch: 60, velocity: 0.8 },
      { start: 0.63, duration: 0.29, pitch: 65, velocity: 0.8 },
      { start: 1.2, duration: 0.3, pitch: 62, velocity: 0.8 },
    ];
    const result = vocalTuneFromTracked(tracked, 2, previous);
    expect(result).toHaveLength(3);
    expect(result.map((n) => n.semitones)).toEqual([2, -1, 0]);
    expect(result[0].pitch).toBe(60);
    expect(result[1].pitch).toBe(65);
    // Re-analysis without previous offsets starts clean, and notes are clamped to the sample.
    const fresh = vocalTuneFromTracked([{ start: 1.9, duration: 0.4, pitch: 60, velocity: 0.8 }], 2, undefined);
    expect(fresh).toEqual([{ start: 1.9, duration: 0.1, pitch: 60, semitones: 0 }]);
  });
});

describe('Vocal Tune persistence', () => {
  it('round-trips vocalTune through JSON + migrate without dropping or changing fields', () => {
    const vocalTune: VocalTuneNote[] = [
      { start: 0.1234, duration: 0.8123, pitch: 57, semitones: 3 },
      { start: 1.1111, duration: 0.7, pitch: 64, semitones: -2 },
    ];
    const raw: Project = {
      version: 3,
      name: 'Tune round-trip',
      bpm: 120,
      key: 'C',
      tracks: [],
      regions: [
        {
          id: 'r1',
          trackId: 't1',
          name: 'Lead',
          start: 0,
          length: 4,
          notes: [],
          audio: { sampleId: 'smp_x', offset: 0.25, gain: 1, pitch: 1.5, stretch: { mode: 'fixed', ratio: 1.1 }, vocalTune },
        },
      ],
      loop: { enabled: false, start: 0, end: 16 },
      masterVolume: 0.8,
      metronome: false,
      meta: { projectId: 'song_x', createdAt: 1, updatedAt: 2 },
    };
    const json = JSON.stringify(raw);
    const back = migrate(JSON.parse(json));
    expect(back.regions[0].audio?.vocalTune).toEqual(vocalTune);
    expect(back.regions[0].audio?.pitch).toBe(1.5);
    expect(back.regions[0].audio?.stretch).toEqual({ mode: 'fixed', ratio: 1.1 });
    expect(back.regions[0].audio?.offset).toBe(0.25);
    // Old projects without the field keep loading; no empty vocalTune is invented.
    const old = migrate({ ...JSON.parse(json), regions: [{ ...JSON.parse(json).regions[0], audio: { sampleId: 'smp_x', offset: 0, gain: 1 } }] });
    expect(old.regions[0].audio?.vocalTune).toBeUndefined();
  });
});
