// After Hours — a produced late-night R&B arrangement in D minor at 84 BPM (72 bars, ~3:26).
// The home loop is still Dm9 | Bbmaj7 | Fmaj7 | Cadd9, one bar each. The pre-hooks, bridge and
// outro turn it around with Gm9 / Asus4 → A7 / Em7b5, so the loop stays recognisable.
// No lyrics and no lead vocal melody: the top line is left for the user. Glass Pluck only answers
// in the gaps, and the verses / rap space are deliberately thinned out.
import type { NoteSpec, PartSpec, SongPlan } from '../generate/plan';

export const AFTER_HOURS_CHORDS = ['Dm9', 'Bbmaj7', 'Fmaj7', 'Cadd9'] as const;
export const AFTER_HOURS_BASS_ROOTS = ['D2', 'Bb1', 'F1', 'C2'] as const;
export const AFTER_HOURS_BARS = 72;

// ---------------------------------------------------------------- harmony

/** Bars where the home loop is replaced or extended (one entry per bar; two chords share the bar evenly). */
export const AFTER_HOURS_TURNAROUNDS: Record<number, readonly string[]> = {
  // Pre-Hook 1 and 2: iv → Vsus4 → V7 instead of Fmaj7 → Cadd9.
  23: ['Gm9'],
  24: ['Asus4', 'A7'],
  47: ['Gm9'],
  48: ['Asus4', 'A7'],
  // Bridge: Dm9 | Bbmaj7 | Gm9 | Asus4 | Bbmaj7 | Cadd9 | Em7b5 | Asus4 → A7.
  51: ['Gm9'],
  52: ['Asus4'],
  53: ['Bbmaj7'],
  54: ['Cadd9'],
  55: ['Em7b5'],
  56: ['Asus4', 'A7'],
  // Outro: the loop returns, then G–A pulls the whole 72 bars back to bar 1.
  71: ['Gm9'],
  72: ['Asus4', 'A7'],
};

/** Chords sounding in a bar (1-based). Bars not listed in AFTER_HOURS_TURNAROUNDS follow the home loop. */
export const afterHoursChordsAtBar = (bar: number): readonly string[] => {
  const override = AFTER_HOURS_TURNAROUNDS[bar];
  if (override) return override;
  return [AFTER_HOURS_CHORDS[(((bar - 1) % 4) + 4) % 4]];
};

/** Chord sounding at a beat inside a bar (0–4); two-chord bars split evenly. */
export const afterHoursChordAt = (bar: number, beatInBar = 0): string => {
  const cs = afterHoursChordsAtBar(bar);
  return cs[Math.min(cs.length - 1, Math.max(0, Math.floor((beatInBar / 4) * cs.length + 1e-7)))];
};

/** Every bar's chord(s): 72 entries, 1-based. */
export const AFTER_HOURS_HARMONY: readonly (readonly string[])[] = Array.from({ length: AFTER_HOURS_BARS }, (_, i) => afterHoursChordsAtBar(i + 1));

const chordAtBeat = (absoluteBeat: number): string => {
  const bar = Math.floor(absoluteBeat / 4) + 1;
  return afterHoursChordAt(bar, absoluteBeat - (bar - 1) * 4);
};

/** Absolute beat where the chord sounding at `absoluteBeat` ends (used to shorten notes at changes). */
const chordSegmentEnd = (absoluteBeat: number): number => {
  const bar = Math.floor(absoluteBeat / 4) + 1;
  const cs = afterHoursChordsAtBar(bar);
  const len = 4 / cs.length;
  const inBar = absoluteBeat - (bar - 1) * 4;
  const i = Math.min(cs.length - 1, Math.max(0, Math.floor(inBar / len + 1e-7)));
  return (bar - 1) * 4 + (i + 1) * len;
};

// ---------------------------------------------------------------- voicings

// MIDI voicings, chosen for smooth voice leading and a full late-night keyboard sound (C4 = 60).
// Each array contains only tones of its chord symbol, so every comping, pad, arpeggio and string
// note is singing the harmony that is actually sounding underneath it.
const COMP: Record<string, number[]> = {
  Dm9: [50, 53, 57, 60, 64], // D3 F3 A3 C4 E4
  Bbmaj7: [46, 53, 57, 62, 65], // Bb2 F3 A3 D4 F4
  Fmaj7: [53, 57, 60, 64, 69], // F3 A3 C4 E4 A4
  Cadd9: [52, 55, 60, 62, 64], // E3 G3 C4 D4 E4
  Gm9: [55, 58, 62, 65, 69], // G3 Bb3 D4 F4 A4
  Asus4: [45, 52, 57, 62, 64], // A2 E3 A3 D4 E4
  A7: [45, 52, 57, 61, 67], // A2 E3 A3 C#4 G4
  Em7b5: [52, 55, 58, 62, 64], // E3 G3 Bb3 D4 E4
};

// Silk Strings: the same chords voiced higher, for the chorus / bridge / turnaround swells.
const STRINGS: Record<string, number[]> = {
  Dm9: [62, 65, 69, 72, 76],
  Bbmaj7: [58, 62, 65, 69, 74, 77],
  Fmaj7: [60, 65, 69, 72, 76],
  Cadd9: [64, 67, 72, 74, 76],
  Gm9: [62, 67, 70, 74, 77, 81],
  Asus4: [57, 62, 64, 69, 74, 76],
  A7: [57, 61, 64, 67, 69, 73],
  Em7b5: [55, 58, 62, 64, 67, 70],
};

// Meta Piano: ascending, chord-tone ladders (eight notes each) from the middle into the air.
const ARP: Record<string, number[]> = {
  Dm9: [62, 65, 69, 72, 76, 81, 84, 89],
  Bbmaj7: [62, 65, 69, 74, 77, 81, 86, 89],
  Fmaj7: [60, 65, 69, 72, 76, 81, 84, 89],
  Cadd9: [62, 64, 67, 72, 74, 76, 79, 84],
  Gm9: [62, 65, 69, 70, 74, 77, 81, 86],
  Asus4: [57, 62, 64, 69, 74, 76, 81, 86],
  A7: [57, 61, 64, 67, 69, 73, 76, 79],
  Em7b5: [52, 55, 58, 62, 64, 67, 70, 74],
};

// Meta Nylon Guitar: the same ladders an octave lower, plus rootless comping voicings.
const NYLON_ARP: Record<string, number[]> = Object.fromEntries(Object.entries(ARP).map(([c, v]) => [c, v.map((p) => p - 12)]));
const NYLON: Record<string, number[]> = Object.fromEntries(Object.entries(COMP).map(([c, v]) => [c, v.slice(1)]));

// Finger Bass: root, octave, fifth and one colour tone (7th, 9th or the suspended 4th) per chord.
const BASS_SHAPES: Record<string, { root: number; octave: number; fifth: number; colour: number }> = {
  Dm9: { root: 38, octave: 50, fifth: 45, colour: 48 }, // D2 · D3 · A2 · C3 (b7)
  Bbmaj7: { root: 34, octave: 46, fifth: 41, colour: 45 }, // Bb1 · Bb2 · F2 · A2 (maj7)
  Fmaj7: { root: 29, octave: 41, fifth: 36, colour: 40 }, // F1 · F2 · C2 · E2 (maj7)
  Cadd9: { root: 36, octave: 48, fifth: 43, colour: 50 }, // C2 · C3 · G2 · D3 (9th)
  Gm9: { root: 31, octave: 43, fifth: 38, colour: 41 }, // G1 · G2 · D2 · F2 (b7)
  Asus4: { root: 33, octave: 45, fifth: 40, colour: 38 }, // A1 · A2 · E2 · D2 (sus4)
  A7: { root: 33, octave: 45, fifth: 40, colour: 43 },
  Em7b5: { root: 40, octave: 52, fifth: 46, colour: 50 }, // E2 · E3 · Bb2 · D3
};

// ---------------------------------------------------------------- helpers

type Vel = number | readonly [number, number];
const ramp = (v: Vel, i: number, bars: number): number => (typeof v === 'number' ? v : bars <= 1 ? v[0] : v[0] + ((v[1] - v[0]) * i) / (bars - 1));
const vel = (v: number) => Math.min(0.98, Math.max(0.12, Math.round(v * 1000) / 1000));
const n = (pitch: number | string, start: number, duration: number, velocity: number): NoteSpec => ({ pitch, start, duration, velocity: vel(velocity) });
const notesPart = (startBar: number, bars: number, notes: NoteSpec[], name: string): PartSpec => ({ type: 'notes', start_bar: startBar, length_bars: bars, notes, name });

// ---------------------------------------------------------------- Velvet Keys

// Each hit is [beat in bar, duration in beats, velocity scale, notes used] — capped at three notes so
// the comping stays light. Bars with two chords are cut at the change so it follows the passing chord.
type Hit = readonly [beat: number, duration: number, scale: number, notes?: number];

const keyHits = (startBar: number, bars: number, name: string, base: Vel, hits: readonly (readonly Hit[])[]): PartSpec => {
  const notes: NoteSpec[] = [];
  for (let i = 0; i < bars; i++) {
    const bar = startBar + i;
    const baseVel = ramp(base, i, bars);
    for (const [beat, dur, scale, count] of hits[i % hits.length]) {
      const abs = (bar - 1) * 4 + beat;
      const voicing = COMP[chordAtBeat(abs)];
      const use = voicing.slice(Math.max(0, voicing.length - Math.min(3, count ?? 3)));
      const end = Math.min(chordSegmentEnd(abs), bar * 4);
      const d = Math.max(0.14, Math.min(dur, end - abs));
      for (const pitch of use) notes.push(n(pitch, i * 4 + beat, d, baseVel * scale));
    }
  }
  return notesPart(startBar, bars, notes, name);
};

// Velvet Keys: sparse and roomy in the intro and verses, pushed and syncopated in the hooks.
const K_INTRO: readonly (readonly Hit[])[] = [
  [[0, 2.6, 0.85]],
  [[0, 2.0, 0.85], [2.75, 0.6, 0.62]],
  [[0, 1.5, 0.9], [2.5, 0.8, 0.72]],
  [[0, 1.3, 0.9], [1.75, 0.45, 0.62], [3.25, 0.5, 0.68]],
];
const K_HA: readonly Hit[] = [[0, 1.4, 1.0], [1.5, 0.45, 0.7], [2.75, 0.55, 0.82]];
const K_HB: readonly Hit[] = [[0, 0.95, 0.95], [1.5, 0.5, 0.75], [2.5, 0.65, 0.82], [3.75, 0.22, 0.58]];
const K_HC: readonly Hit[] = [[0, 1.2, 0.95], [1.75, 0.4, 0.66], [2.5, 0.6, 0.8], [3.5, 0.4, 0.68]];
const K_HOOK: readonly (readonly Hit[])[] = [K_HA, K_HB, K_HA, K_HC, K_HA, K_HB, K_HA, K_HC];
const K_VA: readonly Hit[] = [[0, 2.0, 0.92], [2.75, 0.65, 0.62]];
const K_VB: readonly Hit[] = [[0, 1.1, 0.88], [2.25, 0.95, 0.68]];
const K_VERSE: readonly (readonly Hit[])[] = [K_VA, K_VB, K_VA, K_VB, K_VA, K_VB, K_VA, K_VB];
const K_PA: readonly Hit[] = [[0, 1.0, 0.92], [1.5, 0.5, 0.7], [2.5, 0.65, 0.78], [3.5, 0.35, 0.68]];
const K_PB: readonly Hit[] = [[0, 0.9, 0.95], [1.5, 0.45, 0.72], [2.5, 0.55, 0.78], [3.25, 0.35, 0.68]];
const K_PRE: readonly (readonly Hit[])[] = [K_PA, K_PA, K_PB, K_PB];
const K_2A: readonly Hit[] = [[0, 1.0, 1.0], [1.5, 0.45, 0.72], [2.5, 0.6, 0.8], [3.5, 0.35, 0.7]];
const K_2B: readonly Hit[] = [[0, 0.85, 0.96], [1.75, 0.5, 0.76], [2.75, 0.55, 0.8], [3.5, 0.35, 0.7]];
const K_HOOK2: readonly (readonly Hit[])[] = [K_2A, K_2B, K_2A, K_2B, K_2A, K_2B, K_2A, K_2B];
const K_IA: readonly Hit[] = [[0, 2.4, 0.88], [2.75, 0.75, 0.62]];
const K_IB: readonly Hit[] = [[0, 1.4, 0.84], [2.75, 0.9, 0.66]];
const K_INTERLUDE: readonly (readonly Hit[])[] = [K_IA, K_IB, K_IA, K_IB];
const K_RA: readonly Hit[] = [[0, 2.6, 0.85], [3.0, 0.5, 0.55]];
const K_RB: readonly Hit[] = [[0, 1.5, 0.8], [2.25, 1.1, 0.65]];
const K_RAP: readonly (readonly Hit[])[] = [K_RA, K_RB, K_RA, K_RB, K_RA, K_RB, K_RA, K_RB];
const K_BRIDGE: readonly (readonly Hit[])[] = [
  [[0, 2.4, 0.82], [3.0, 0.6, 0.55]],
  [[0, 1.6, 0.85], [2.5, 0.7, 0.62]],
  [[0, 1.4, 0.86], [1.75, 0.5, 0.58], [2.75, 0.8, 0.68]],
  [[0, 0.95, 0.88], [1.5, 0.45, 0.62], [2.5, 0.5, 0.68], [3.25, 0.45, 0.64]],
  [[0, 0.9, 0.9], [1.5, 0.4, 0.66], [2.5, 0.55, 0.72], [3.25, 0.4, 0.66]],
  [[0, 0.85, 0.92], [1.5, 0.5, 0.7], [2.25, 0.45, 0.7], [3.25, 0.45, 0.72]],
  [[0, 0.85, 0.94], [1.5, 0.4, 0.7], [2.25, 0.45, 0.72], [3.0, 0.4, 0.7], [3.5, 0.3, 0.64]],
  [[0, 0.85, 0.96], [1.5, 0.4, 0.74], [2.0, 0.35, 0.7], [2.75, 0.4, 0.72], [3.5, 0.3, 0.66], [3.75, 0.2, 0.62]],
];
const K_FA: readonly Hit[] = [[0, 0.95, 1.0], [1.5, 0.45, 0.74], [2.5, 0.6, 0.82], [3.5, 0.4, 0.72]];
const K_FB: readonly Hit[] = [[0, 0.8, 0.98], [0.75, 0.25, 0.55], [1.5, 0.55, 0.78], [2.5, 0.4, 0.72], [3.5, 0.4, 0.74]];
const K_FINAL: readonly (readonly Hit[])[] = [K_FA, K_FB, K_FA, K_FB, K_FA, K_FB, K_FA, K_FB];
const K_OUT_A: readonly Hit[] = [[0, 2.8, 0.8], [3.0, 0.6, 0.55]];
const K_OUT_B: readonly Hit[] = [[0, 2.0, 0.76], [2.75, 0.8, 0.6]];
const K_OUTRO: readonly (readonly Hit[])[] = [K_HA, K_HB, K_HA, K_HC, K_VA, K_VB, K_OUT_A, K_OUT_B];

// ---------------------------------------------------------------- Aurora Pad

// A light three-note bed (top of the COMP voicing): present in Intro, Hook, Verse, Hook 2, Final Hook
// and Outro; it sits out the Pre-Hooks, Interlude, Bridge and the Rap space so those stay open.
const padPart = (startBar: number, bars: number, name: string, base: Vel): PartSpec => {
  const notes: NoteSpec[] = [];
  for (let i = 0; i < bars; i++) {
    const bar = startBar + i;
    const cs = afterHoursChordsAtBar(bar);
    const baseVel = ramp(base, i, bars);
    cs.forEach((symbol, j) => {
      const from = j * (4 / cs.length);
      const to = (j + 1) * (4 / cs.length);
      for (const pitch of COMP[symbol].slice(-3)) notes.push(n(pitch, i * 4 + from, (to - from) * 0.97, baseVel));
    });
  }
  return notesPart(startBar, bars, notes, name);
};

const PAD_SECTIONS = [
  [1, 4, 0.42, 'Intro pad'],
  [5, 8, 0.46, 'Hook pad'],
  [13, 8, 0.36, 'Verse pad'],
  [25, 8, 0.48, 'Hook 2 pad'],
  [57, 8, 0.52, 'Final Hook pad'],
  [65, 8, 0.42, 'Outro pad'],
] as const;

// ---------------------------------------------------------------- Silk Strings

/** Sustained string chords, one chord per sounding harmony; the velocity may ramp over the part. */
const stringsPart = (startBar: number, bars: number, name: string, base: Vel, count = 3): PartSpec => {
  const notes: NoteSpec[] = [];
  for (let i = 0; i < bars; i++) {
    const bar = startBar + i;
    const cs = afterHoursChordsAtBar(bar);
    const baseVel = ramp(base, i, bars);
    cs.forEach((symbol, j) => {
      const from = j * (4 / cs.length);
      const to = (j + 1) * (4 / cs.length);
      for (const pitch of STRINGS[symbol].slice(0, count)) notes.push(n(pitch, i * 4 + from, (to - from) * 0.97, baseVel));
    });
  }
  return notesPart(startBar, bars, notes, name);
};

// The Final Hook's slow strings counter-line: one long chord tone per bar (never a busy lead).
const FINAL_STRING_LINE: Record<string, number> = { Dm9: 81, Bbmaj7: 81, Fmaj7: 84, Cadd9: 79 }; // A5 · A5 · C6 · G5
const finalStringLine = (): PartSpec => {
  const notes: NoteSpec[] = [];
  for (let i = 0; i < 8; i++) notes.push(n(FINAL_STRING_LINE[afterHoursChordAt(57 + i)], i * 4, 3.85, 0.45));
  return notesPart(57, 8, notes, 'Final Hook counter-line');
};

// ---------------------------------------------------------------- Meta Piano filigree

type ArpStep = readonly [step16: number, ladderIndex: number, scale?: number];

// 8th-note "flow" patterns: singing broken chords with an airy tail.
const P_FLOW_A: readonly ArpStep[] = [[0, 0, 1], [2, 1, 0.82], [4, 2, 0.9], [6, 3, 0.78], [8, 4, 0.95], [10, 5, 0.82], [12, 4, 0.84], [14, 2, 0.72]];
const P_FLOW_B: readonly ArpStep[] = [[0, 0, 0.95], [2, 2, 0.8], [4, 1, 0.82], [6, 3, 0.8], [8, 4, 0.92], [10, 5, 0.84], [12, 4, 0.8], [14, 5, 0.74], [15, 2, 0.64]];
// 16th-note filigree: lighter off-16ths between the accented chord tones.
const P_16_A: readonly ArpStep[] = [[0, 0, 1], [1, 1, 0.62], [2, 2, 0.76], [3, 1, 0.58], [4, 3, 0.88], [5, 2, 0.62], [6, 4, 0.78], [7, 2, 0.58], [8, 5, 0.94], [9, 4, 0.64], [10, 3, 0.78], [11, 2, 0.58], [12, 4, 0.86], [13, 5, 0.66], [14, 6, 0.82], [15, 4, 0.62]];
const P_16_B: readonly ArpStep[] = [[0, 0, 0.96], [1, 2, 0.62], [2, 1, 0.74], [3, 2, 0.58], [4, 4, 0.86], [5, 3, 0.62], [6, 5, 0.78], [7, 3, 0.58], [8, 6, 0.92], [9, 5, 0.64], [10, 4, 0.78], [11, 3, 0.58], [12, 5, 0.84], [13, 6, 0.66], [14, 4, 0.8], [15, 2, 0.62]];
const P_SPARSE: readonly ArpStep[] = [[0, 0, 0.92], [2, 2, 0.72], [4, 3, 0.8], [6, 1, 0.68], [8, 4, 0.86], [10, 2, 0.72], [12, 3, 0.76], [14, 1, 0.64]];
const P_QUARTER: readonly ArpStep[] = [[0, 0, 0.9], [4, 2, 0.76], [8, 4, 0.82], [12, 3, 0.72]];
const P_16_RISE: readonly ArpStep[] = [
  [0, 0, 0.66], [1, 1, 0.69], [2, 2, 0.72], [3, 3, 0.75],
  [4, 1, 0.77], [5, 2, 0.8], [6, 3, 0.83], [7, 4, 0.86],
  [8, 2, 0.88], [9, 3, 0.9], [10, 4, 0.92], [11, 5, 0.95],
  [12, 3, 0.96], [13, 4, 0.98], [14, 5, 1], [15, 6, 1],
];

/** Broken-chord arpeggio from a ladder that already contains only chord tones. */
const arpPart = (
  startBar: number,
  bars: number,
  name: string,
  base: Vel,
  patterns: readonly (readonly ArpStep[] | null)[],
  ladders: Record<string, number[]> = ARP,
): PartSpec => {
  const notes: NoteSpec[] = [];
  for (let i = 0; i < bars; i++) {
    const bar = startBar + i;
    const pattern = patterns[i % patterns.length];
    if (!pattern) continue;
    const baseVel = ramp(base, i, bars);
    const sorted = [...pattern].sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < sorted.length; k++) {
      const [step, idx, scale = 0.8] = sorted[k];
      const abs = (bar - 1) * 4 + step * 0.25;
      const next = k + 1 < sorted.length ? sorted[k + 1][0] : 16;
      const gap = (next - step) * 0.25;
      const end = Math.min(chordSegmentEnd(abs), bar * 4);
      const dur = Math.max(0.14, Math.min(gap * 0.9, end - abs));
      const ladder = ladders[chordAtBeat(abs)];
      notes.push(n(ladder[idx % ladder.length], i * 4 + step * 0.25, dur, baseVel * scale));
    }
  }
  return notesPart(startBar, bars, notes, name);
};

const pianoFlow: readonly (readonly ArpStep[])[] = [P_FLOW_A, P_FLOW_B, P_FLOW_A, P_FLOW_B];
const pianoFinal: readonly (readonly ArpStep[])[] = [P_FLOW_A, P_FLOW_B, P_FLOW_A, P_FLOW_B, P_16_A, P_16_B, P_16_A, P_16_B];

// Interlude answers: the piano echoes the nylon's calls in bars 34 and 36 (high, soft, chord tones).
const interludePiano = (): PartSpec => {
  const notes: NoteSpec[] = [
    // bar 34 — Bbmaj7
    n('A5', 4.5, 0.5, 0.4), n('F5', 5.0, 0.5, 0.36), n('D5', 5.5, 0.5, 0.34), n('F5', 6.25, 0.5, 0.38), n('A5', 6.75, 0.75, 0.4),
    // bar 36 — Cadd9
    n('G5', 12.5, 0.5, 0.4), n('E5', 13.0, 0.5, 0.36), n('D5', 13.5, 0.5, 0.34), n('E5', 14.25, 0.5, 0.38), n('G5', 14.75, 0.75, 0.4),
  ];
  return notesPart(33, 4, notes, 'Interlude echoes');
};

// ---------------------------------------------------------------- Meta Nylon Guitar

// Plucked chord comping (short off-beat answers; same Hit format as the keys, on the nylon voicings).
const nylonComp = (startBar: number, bars: number, name: string, base: Vel, hits: readonly (readonly Hit[])[]): PartSpec => {
  const notes: NoteSpec[] = [];
  for (let i = 0; i < bars; i++) {
    const bar = startBar + i;
    const baseVel = ramp(base, i, bars);
    for (const [beat, dur, scale, count] of hits[i % hits.length]) {
      const abs = (bar - 1) * 4 + beat;
      const voicing = NYLON[chordAtBeat(abs)];
      const use = voicing.slice(Math.max(0, voicing.length - (count ?? 3)));
      const end = Math.min(chordSegmentEnd(abs), bar * 4);
      const d = Math.max(0.14, Math.min(dur, end - abs));
      for (const pitch of use) notes.push(n(pitch, i * 4 + beat, d, baseVel * scale));
    }
  }
  return notesPart(startBar, bars, notes, name);
};

// Gentle broken chords for the verses, bridge and the interlude calls.
const N_VA: readonly ArpStep[] = [[0, 0, 0.88], [4, 2, 0.64], [8, 3, 0.74], [12, 1, 0.66]];
const N_VB: readonly ArpStep[] = [[0, 0, 0.86], [4, 3, 0.64], [8, 2, 0.72], [12, 4, 0.68]];
const N_FLOW: readonly ArpStep[] = [[0, 0, 0.9], [2, 1, 0.74], [4, 2, 0.84], [6, 3, 0.74], [8, 4, 0.86], [10, 5, 0.76], [12, 4, 0.78], [14, 2, 0.7]];

// Hook 1: soft off-beat answers, leaving the top line alone.
const N_HA: readonly Hit[] = [[1.5, 0.35, 0.86, 3], [3.5, 0.4, 0.78, 3]];
const N_HB: readonly Hit[] = [[1.5, 0.35, 0.86, 3], [2.75, 0.3, 0.66, 3], [3.5, 0.4, 0.8, 3]];
// Hook 2: a little more syncopated movement.
const N_K2A: readonly Hit[] = [[1.5, 0.35, 0.86, 3], [3.5, 0.4, 0.82, 3]];
const N_K2B: readonly Hit[] = [[0.75, 0.3, 0.64, 3], [1.5, 0.35, 0.86, 3], [3.5, 0.35, 0.8, 3]];
// Final Hook: the fuller syncopated nylon skank.
const N_FA: readonly Hit[] = [[0.75, 0.3, 0.66, 3], [1.5, 0.35, 0.86, 3], [3.5, 0.4, 0.84, 3]];
const N_FB: readonly Hit[] = [[1.5, 0.35, 0.86, 3], [2.5, 0.35, 0.76, 3], [3.5, 0.35, 0.82, 3]];

// ---------------------------------------------------------------- Finger Bass

// Bass token: R root, O octave, F fifth, C colour tone, A chromatic approach to the next bar's root.
type BassToken = 'R' | 'O' | 'F' | 'C' | 'A';
type BassHit = readonly [beat: number, duration: number, token: BassToken, scale: number];

const bassPitch = (token: BassToken, abs: number): number => {
  const shape = BASS_SHAPES[chordAtBeat(abs)];
  if (token === 'R') return shape.root;
  if (token === 'O') return shape.octave;
  if (token === 'F') return shape.fifth;
  if (token === 'C') return shape.colour;
  const nextBar = Math.floor(abs / 4) + 2;
  return BASS_SHAPES[afterHoursChordsAtBar(nextBar)[0]].root - 1;
};

const bassPart = (startBar: number, bars: number, name: string, base: Vel, patterns: readonly (readonly BassHit[])[]): PartSpec => {
  const notes: NoteSpec[] = [];
  for (let i = 0; i < bars; i++) {
    const bar = startBar + i;
    const baseVel = ramp(base, i, bars);
    for (const [beat, dur, token, scale] of patterns[i % patterns.length]) {
      const abs = (bar - 1) * 4 + beat;
      const end = Math.min(chordSegmentEnd(abs), bar * 4);
      const d = Math.max(0.12, Math.min(dur, end - abs));
      notes.push(n(bassPitch(token, abs), i * 4 + beat, d, baseVel * scale));
    }
  }
  return notesPart(startBar, bars, notes, name);
};

const B_INTRO_1: readonly BassHit[] = [[0, 1.7, 'R', 0.95], [2.75, 0.5, 'O', 0.68], [3.5, 0.4, 'C', 0.6]];
const B_INTRO_2: readonly BassHit[] = [[0, 1.25, 'R', 0.92], [1.5, 0.4, 'F', 0.65], [2.5, 0.8, 'R', 0.78], [3.5, 0.4, 'A', 0.6]];
const B_V1: readonly BassHit[] = [[0, 1.4, 'R', 0.95], [2.5, 0.7, 'F', 0.74], [3.5, 0.45, 'O', 0.66]];
const B_V2: readonly BassHit[] = [[0, 1.0, 'R', 0.92], [1.75, 0.9, 'R', 0.78], [3.0, 0.5, 'O', 0.68]];
const B_H1: readonly BassHit[] = [[0, 0.7, 'R', 1], [1.5, 0.4, 'O', 0.74], [2.5, 0.45, 'F', 0.8], [3.5, 0.3, 'C', 0.68]];
const B_H2: readonly BassHit[] = [[0, 0.65, 'R', 0.98], [0.75, 0.22, 'R', 0.5], [1.5, 0.4, 'O', 0.76], [2.5, 0.45, 'C', 0.74], [3.25, 0.35, 'F', 0.78], [3.75, 0.2, 'A', 0.62]];
const B_P1: readonly BassHit[] = [[0, 0.9, 'R', 0.95], [1.5, 0.5, 'O', 0.72], [2.25, 0.5, 'F', 0.74], [3.25, 0.4, 'C', 0.68]];
const B_P2: readonly BassHit[] = [[0, 0.9, 'R', 0.96], [1.5, 0.45, 'O', 0.75], [2.5, 0.4, 'F', 0.74], [3.5, 0.4, 'A', 0.62]];
const B_P3: readonly BassHit[] = [[0, 0.85, 'R', 0.97], [1.25, 0.4, 'O', 0.78], [2.0, 0.45, 'F', 0.75], [3.25, 0.4, 'C', 0.72]];
const B_P4: readonly BassHit[] = [[0, 0.8, 'R', 0.98], [1.25, 0.4, 'O', 0.8], [2.5, 0.4, 'R', 0.8], [3.25, 0.35, 'C', 0.75], [3.75, 0.2, 'A', 0.66]];
const B_K1: readonly BassHit[] = [[0, 0.6, 'R', 1], [1.5, 0.35, 'O', 0.76], [2.5, 0.4, 'F', 0.78], [3.25, 0.35, 'C', 0.72], [3.75, 0.2, 'A', 0.64]];
const B_K2: readonly BassHit[] = [[0, 0.55, 'R', 0.98], [0.75, 0.2, 'R', 0.52], [1.5, 0.35, 'O', 0.78], [2.5, 0.35, 'F', 0.78], [3.25, 0.35, 'C', 0.72], [3.5, 0.25, 'O', 0.76]];
const B_L1: readonly BassHit[] = [[0, 2.4, 'R', 0.9], [2.75, 0.4, 'O', 0.58], [3.5, 0.35, 'F', 0.55]];
const B_L2: readonly BassHit[] = [[0, 1.8, 'R', 0.88], [2.75, 0.7, 'O', 0.68], [3.5, 0.35, 'C', 0.58]];
const B_L4: readonly BassHit[] = [[0, 1.6, 'R', 0.9], [2.25, 0.8, 'F', 0.7], [3.25, 0.4, 'O', 0.66]];
const B_R1: readonly BassHit[] = [[0, 0.65, 'R', 0.95], [2.0, 1.2, 'R', 0.86], [3.5, 0.3, 'O', 0.62]];
const B_R2: readonly BassHit[] = [[0, 0.65, 'R', 0.95], [1.5, 0.35, 'O', 0.66], [2.0, 1.1, 'R', 0.84]];
const B_R2B: readonly BassHit[] = [[0, 0.65, 'R', 0.95], [1.5, 0.35, 'O', 0.66], [2.0, 1.0, 'R', 0.83], [3.25, 0.3, 'F', 0.64]];
const B_G1: readonly BassHit[] = [[0, 2.2, 'R', 0.8], [3.5, 0.4, 'F', 0.55], [3.75, 0.2, 'A', 0.5]];
const B_G2: readonly BassHit[] = [[0, 2.0, 'R', 0.78], [2.75, 0.35, 'O', 0.62], [3.5, 0.4, 'C', 0.58]];
const B_G3: readonly BassHit[] = [[0, 1.5, 'R', 0.82], [2.5, 0.8, 'R', 0.72], [3.5, 0.35, 'C', 0.6]];
const B_G4: readonly BassHit[] = [[0, 1.0, 'R', 0.84], [1.75, 0.4, 'R', 0.5], [2.25, 1.1, 'F', 0.7], [3.5, 0.4, 'O', 0.65]];
const B_G5: readonly BassHit[] = [[0, 0.8, 'R', 0.86], [1.5, 0.5, 'F', 0.7], [2.5, 0.45, 'O', 0.72], [3.25, 0.35, 'C', 0.65]];
const B_G6: readonly BassHit[] = [[0, 0.9, 'R', 0.88], [1.5, 0.4, 'O', 0.72], [2.25, 0.45, 'F', 0.72], [3.0, 0.35, 'C', 0.66], [3.5, 0.4, 'R', 0.7]];
const B_G7: readonly BassHit[] = [[0, 0.75, 'R', 0.9], [1.25, 0.35, 'O', 0.74], [2.0, 0.45, 'F', 0.72], [2.75, 0.35, 'C', 0.68], [3.25, 0.35, 'R', 0.74]];
const B_G8: readonly BassHit[] = [[0, 0.55, 'R', 0.95], [1.25, 0.35, 'O', 0.78], [2.0, 0.35, 'F', 0.76], [2.75, 0.35, 'R', 0.82], [3.5, 0.3, 'C', 0.76], [3.75, 0.2, 'A', 0.66]];
const B_F1: readonly BassHit[] = [[0, 0.55, 'R', 1], [0.75, 0.2, 'R', 0.5], [1.25, 0.3, 'O', 0.74], [1.75, 0.3, 'F', 0.78], [2.5, 0.4, 'R', 0.84], [3.0, 0.3, 'C', 0.72], [3.5, 0.3, 'O', 0.78]];
const B_F2: readonly BassHit[] = [[0, 0.5, 'R', 0.98], [0.75, 0.25, 'O', 0.74], [1.5, 0.3, 'C', 0.74], [2.25, 0.35, 'R', 0.82], [3.25, 0.35, 'F', 0.78], [3.75, 0.2, 'A', 0.64]];
const B_O7: readonly BassHit[] = [[0, 2.0, 'R', 0.78], [2.75, 0.5, 'O', 0.62], [3.5, 0.35, 'C', 0.56]];
const B_O8: readonly BassHit[] = [[0, 1.4, 'R', 0.8], [2.25, 0.6, 'F', 0.62], [3.0, 0.35, 'C', 0.58], [3.5, 0.3, 'O', 0.6]];

// ---------------------------------------------------------------- Glass Pluck answers

const p = (pitch: string, start: number, duration: number, velocity: number): NoteSpec => ({ pitch, start, duration, velocity });
const pluckPart = (startBar: number, notes: NoteSpec[], name: string): PartSpec => ({ type: 'notes', start_bar: startBar, length_bars: 4, notes, name });

// 3–5 chord tones in the last two bars of a 4-bar phrase: bars 1–2 stay open for the voice.
const PLUCK = {
  hookA: [p('A4', 10, 0.75, 0.44), p('C5', 11, 0.75, 0.46), p('D5', 12.5, 1, 0.5), p('E5', 14, 1.25, 0.47)],
  hookB: [p('E5', 9.5, 0.5, 0.44), p('C5', 10.5, 0.75, 0.42), p('G4', 13, 1, 0.45), p('D5', 15, 0.75, 0.44)],
  hookC: [p('A4', 10, 0.75, 0.46), p('C5', 11, 0.6, 0.46), p('E5', 12.5, 0.75, 0.5), p('D5', 13.5, 0.5, 0.45), p('G5', 14.25, 1, 0.48)],
  finalA: [p('A4', 10, 0.75, 0.48), p('C5', 11, 0.6, 0.48), p('D5', 12.5, 0.75, 0.52), p('E5', 14, 0.75, 0.5), p('G5', 14.75, 1, 0.46)],
  finalB: [p('E5', 9.5, 0.5, 0.46), p('C5', 10.5, 0.75, 0.44), p('A4', 11.5, 0.5, 0.42), p('D5', 13, 0.75, 0.46), p('G4', 14.5, 1.25, 0.42)],
  verse: [p('C5', 10, 0.75, 0.44), p('A4', 11.25, 0.75, 0.42), p('G4', 13, 1.25, 0.42), p('D5', 14.75, 0.75, 0.42)],
  interlude: [p('A4', 9, 0.5, 0.43), p('C5', 10, 0.5, 0.45), p('E5', 11, 0.75, 0.46), p('D5', 13, 1, 0.46), p('G4', 14, 0.75, 0.42)],
  bridge1: [p('D5', 9.5, 0.6, 0.44), p('F5', 10.5, 0.6, 0.46), p('A5', 11.5, 0.75, 0.44), p('E5', 13, 0.75, 0.46), p('D5', 14.5, 1.25, 0.42)],
  bridge2: [p('D5', 9, 0.6, 0.44), p('G4', 10, 0.5, 0.42), p('Bb4', 11, 0.75, 0.46), p('E5', 13, 0.75, 0.46), p('C#5', 14.5, 1.25, 0.44)],
  outro: [p('A4', 9.5, 0.7, 0.4), p('C5', 10.5, 0.7, 0.42), p('E5', 13, 2, 0.44)],
  outro2: [p('D5', 9, 0.6, 0.42), p('Bb4', 10.25, 0.75, 0.4), p('A4', 11.25, 0.75, 0.4), p('E5', 13, 0.6, 0.44), p('C#5', 14.5, 1.25, 0.4)],
};

// ---------------------------------------------------------------- Studio Kit

// Every grid is 16 steps = one bar of sixteenth notes (x = hit, X = accent, o = ghost, . = rest).
type Grid = Record<string, string>;
const REST16 = '................';
const grid = (...bars: Grid[]): Grid => {
  const out: Grid = {};
  const keys = new Set(bars.flatMap((b) => Object.keys(b)));
  for (const k of keys) out[k] = bars.map((b) => b[k] ?? REST16).join('');
  return out;
};

const H1: Grid = { kick: 'x.......x.......', snare: '........x.......', hihat: 'x.x.x.x.x.x.x.x.', openhat: '..............x.' };
const H2: Grid = { kick: 'x.......x.....x.', snare: '........x......o', hihat: 'x.x.x.x.x.x.x...', openhat: '..............x.' };
// Fills at the end of every 4th bar: snare into a rising three-tom run.
const HFILL_A: Grid = { kick: 'x.......x.......', snare: '........x...x...', hihat: 'x.x.x.x.x.x.....', lowtom: '.............x..', midtom: '..............x.', hightom: '...............x' };
const HFILL_B: Grid = { kick: 'x.......x.....x.', snare: '........x.x.x...', hihat: 'x.x.x.x.x.x.....', lowtom: '.............x..', midtom: '..............x.', hightom: '...............x' };
// A light half-note ride lifts Hook 2 and the Final Hook without busy cymbal work.
const RIDE_H = 'x.......x.......';
const RIDE_H_FILL = 'x.......x.......';
const H1R: Grid = { ...H1, ride: RIDE_H };
const H2R: Grid = { ...H2, ride: RIDE_H };
const HFILL_AR: Grid = { ...HFILL_A, ride: RIDE_H_FILL };
const HFILL_BR: Grid = { ...HFILL_B, ride: RIDE_H_FILL };
const H1F: Grid = { ...H1R, clap: '........x.......' };
const H2F: Grid = { ...H2R, clap: '........x.......' };
const HFILL_AF: Grid = { ...HFILL_AR, clap: '........x.......' };
const HFILL_BF: Grid = { ...HFILL_BR, clap: '........x.......' };

// Verse: quarter-note hats, a ghost snare and a held open hat, with a light rim adding motion halfway.
const V1: Grid = { kick: 'x.......x.......', snare: '........x.......', hihat: 'x...x...x...x...' };
const V2: Grid = { kick: 'x.......x.....x.', snare: '........x......o', hihat: 'x...x...x...x...', openhat: '..............o.' };
const V2B: Grid = { ...V2, rim: '....o.......o...' };
const VFILL: Grid = { kick: 'x.......x.......', snare: '........x.......', hihat: 'x...x...x.......', lowtom: '............x...', midtom: '.............x..', hightom: '..............x.' };

// Pre-hooks: the groove tightens and hands over to a snare roll.
const RISE_A: Grid = { kick: 'x.......x.....x.', snare: '........x...ooxX', hihat: 'x.x.x.x.x.x.....' };
const RISE_B: Grid = { kick: 'x.......x.....x.', snare: '........x...oXoX', hihat: 'x.x.x.x.x.x.x.x.' };

// Breakdown: kick, rim and off-beat hats (interlude, bridge opening, outro tail).
const BRK1: Grid = { kick: 'x.......x.......', rim: '....x.......x...', hihat: '..x...x...x...x.' };
const BRK2: Grid = { kick: 'x.......x.....x.', rim: '....x.......x...', hihat: '..x...x...x...x.', openhat: '..............x.' };
const BRK_FILL: Grid = { kick: 'x.......x.......', rim: '....x.......x...', hihat: '..x...x...x.....', lowtom: '............x...', midtom: '.............x..', hightom: '..............x.' };
const BRIDGE_3: Grid = { kick: 'x.......x.......', rim: '....x.......x...', hihat: '..x...x...x...x.', snare: '........x.......' };

// Rap space: syncopated kick, rim on 2 and 4, off-beat hats — sparse on purpose.
const R1: Grid = { kick: 'x.....x.x.......', snare: '........x.......', hihat: '..x...x...x...x.', rim: '....x.......x...' };
const R2: Grid = { kick: 'x.....x.x.....x.', snare: '........x......o', hihat: '..x...x...x...x.', rim: '....x.......x...' };
const R3: Grid = { ...R1, kick: 'x.....x.x...x...', openhat: '..............o.' };
const R2F: Grid = { kick: 'x.....x.x.....x.', snare: '........x...o.ox', hihat: '..x...x...x.....', rim: '....x.......x...' };

// Intro: a soft tick, then rim, then a muffled kick, then a snare pick-up into the Hook.
const INTRO_1: Grid = { hihat: '..o...o...o...o.' };
const INTRO_2: Grid = { hihat: '..o...o...o...o.', rim: '....o.......o...' };
const INTRO_3: Grid = { kick: 'o.......o.......', hihat: '..x...x...x...x.', rim: '....x.......x...' };
const INTRO_4: Grid = { kick: 'o.......o.....o.', hihat: '..x...x...x...x.', rim: '....x.......x...', snare: '............o.oX' };

export const AFTER_HOURS_DRUMS: Record<
  'intro' | 'hook' | 'verse' | 'preHook' | 'hook2' | 'interlude' | 'rap' | 'preHook2' | 'bridge' | 'finalHook' | 'outro',
  { start: number; bars: number; name: string; pattern: Grid }
> = {
  intro: { start: 1, bars: 4, name: 'Intro build', pattern: grid(INTRO_1, INTRO_2, INTRO_3, INTRO_4) },
  hook: { start: 5, bars: 8, name: 'Half-time hook', pattern: grid({ ...H1, crash: 'X...............' }, H2, H1, HFILL_A, H1, H2, H1, HFILL_B) },
  verse: { start: 13, bars: 8, name: 'Verse groove', pattern: grid(V1, V2, V1, V2B, V1, V2, V1, VFILL) },
  preHook: { start: 21, bars: 4, name: 'Pre-hook lift', pattern: grid(V2, V2B, H1, RISE_A) },
  hook2: { start: 25, bars: 8, name: 'Second hook', pattern: grid({ ...H1R, crash: 'X...............' }, H2R, H1R, HFILL_AR, H1R, H2R, H1R, HFILL_BR) },
  interlude: { start: 33, bars: 4, name: 'Interlude breakdown', pattern: grid(BRK1, BRK2, BRK1, BRK_FILL) },
  rap: { start: 37, bars: 8, name: 'Rap space', pattern: grid(R1, R2, R1, R2, R1, R3, R1, R2F) },
  preHook2: { start: 45, bars: 4, name: 'Second pre-hook lift', pattern: grid(V2B, H1, H2, RISE_B) },
  bridge: { start: 49, bars: 8, name: 'Bridge build', pattern: grid(BRK1, BRK1, BRK2, BRK2, BRIDGE_3, BRIDGE_3, RISE_A, RISE_B) },
  finalHook: { start: 57, bars: 8, name: 'Final hook', pattern: grid({ ...H1F, crash: 'X...............' }, H2F, H1F, HFILL_AF, { ...H1F, crash: 'X...............' }, H2F, H1F, HFILL_BF) },
  outro: { start: 65, bars: 8, name: 'Outro wind-down', pattern: grid(H1, H2, H1, HFILL_A, V1, V2, BRK1, BRK2) },
};

const drumParts = (): PartSpec[] =>
  (Object.keys(AFTER_HOURS_DRUMS) as (keyof typeof AFTER_HOURS_DRUMS)[]).map((key) => {
    const d = AFTER_HOURS_DRUMS[key];
    return { type: 'drums', start_bar: d.start, bars: d.bars, pattern: d.pattern, name: d.name };
  });

// ---------------------------------------------------------------- the song

export const afterHours: SongPlan = {
  id: 'afterhours',
  name: 'After Hours',
  bpm: 84,
  key: 'Dm',
  tracks: [
    {
      name: 'Velvet Keys',
      instrument: 'velvet-keys',
      volume: 1.35,
      pan: -0.08,
      reverb: 0.3,
      parts: [
        keyHits(1, 4, 'Intro comp', 0.5, K_INTRO),
        keyHits(5, 8, 'Hook comp', 0.6, K_HOOK),
        keyHits(13, 8, 'Verse comp', 0.54, K_VERSE),
        keyHits(21, 4, 'Pre-Hook comp', [0.54, 0.64], K_PRE),
        keyHits(25, 8, 'Hook 2 comp', 0.62, K_HOOK2),
        keyHits(33, 4, 'Interlude comp', 0.48, K_INTERLUDE),
        keyHits(37, 8, 'Rap-space comp', 0.46, K_RAP),
        keyHits(45, 4, 'Pre-Hook 2 comp', [0.58, 0.68], K_PRE),
        keyHits(49, 8, 'Bridge comp', [0.56, 0.66], K_BRIDGE),
        keyHits(57, 8, 'Final Hook comp', 0.66, K_FINAL),
        keyHits(65, 8, 'Outro comp', [0.56, 0.46], K_OUTRO),
      ],
    },
    {
      name: 'Aurora Pad',
      instrument: 'aurora-pad',
      volume: 1.0,
      reverb: 0.55,
      parts: PAD_SECTIONS.flatMap(([start, bars, velocity, name]) => padPart(start, bars, name, velocity)),
    },
    {
      name: 'Finger Bass',
      instrument: 'finger-bass',
      volume: 0.5,
      reverb: 0.03,
      parts: [
        bassPart(3, 2, 'Intro bass pickup', 0.66, [B_INTRO_1, B_INTRO_2]),
        bassPart(5, 8, 'Hook bass', 0.84, [B_H1, B_H2, B_H1, B_H2, B_H1, B_H2, B_H1, B_H2]),
        bassPart(13, 8, 'Verse bass', 0.74, [B_V1, B_V2, B_V1, B_V2, B_V1, B_V2, B_V1, B_V2]),
        bassPart(21, 4, 'Pre-Hook bass', [0.8, 0.86], [B_P1, B_P2, B_P3, B_P4]),
        bassPart(25, 8, 'Hook 2 bass', 0.86, [B_K1, B_K2, B_K1, B_K2, B_K1, B_K2, B_K1, B_K2]),
        bassPart(33, 4, 'Interlude bass', 0.76, [B_L1, B_L2, B_L1, B_L4]),
        bassPart(37, 8, 'Rap-space bass', 0.8, [B_R1, B_R2, B_R1, B_R2, B_R1, B_R2B, B_R1, B_R2]),
        bassPart(45, 4, 'Pre-Hook 2 bass', [0.82, 0.88], [B_P1, B_P2, B_P3, B_P4]),
        bassPart(49, 8, 'Bridge bass', [0.76, 0.86], [B_G1, B_G2, B_G3, B_G4, B_G5, B_G6, B_G7, B_G8]),
        bassPart(57, 8, 'Final Hook bass', 0.9, [B_F1, B_F2, B_F1, B_F2, B_F1, B_F2, B_F1, B_F2]),
        bassPart(65, 8, 'Outro bass', [0.8, 0.72], [B_H1, B_H2, B_V1, B_V2, B_V1, B_V2, B_O7, B_O8]),
      ],
    },
    {
      name: 'Studio Kit',
      instrument: 'kit-studio',
      kind: 'drums',
      volume: 0.58,
      reverb: 0.1,
      parts: drumParts(),
    },
    {
      name: 'Glass Pluck',
      instrument: 'pluck',
      volume: 1.1,
      pan: 0.14,
      reverb: 0.42,
      parts: [
        pluckPart(5, PLUCK.hookA, 'Hook answer 1'),
        pluckPart(9, PLUCK.hookB, 'Hook answer 2'),
        pluckPart(17, PLUCK.verse, 'Verse answer'),
        pluckPart(25, PLUCK.hookC, 'Hook 2 answer 1'),
        pluckPart(29, PLUCK.hookB, 'Hook 2 answer 2'),
        pluckPart(33, PLUCK.interlude, 'Interlude answer'),
        pluckPart(49, PLUCK.bridge1, 'Bridge answer 1'),
        pluckPart(53, PLUCK.bridge2, 'Bridge answer 2'),
        pluckPart(57, PLUCK.finalA, 'Final hook answer 1'),
        pluckPart(61, PLUCK.finalB, 'Final hook answer 2'),
        pluckPart(65, PLUCK.outro, 'Outro answer 1'),
        pluckPart(69, PLUCK.outro2, 'Outro answer 2'),
      ],
    },
    {
      name: 'Meta Piano',
      instrument: 'meta-piano',
      volume: 1.15,
      pan: 0.18,
      reverb: 0.38,
      parts: [
        arpPart(3, 2, 'Intro arpeggio', 0.34, [P_FLOW_A, P_FLOW_B]),
        arpPart(23, 2, 'Pre-Hook run', [0.32, 0.46], [P_FLOW_A, P_16_RISE]),
        arpPart(29, 4, 'Hook 2 filigree', 0.4, pianoFlow),
        interludePiano(),
        arpPart(47, 2, 'Pre-Hook 2 run', [0.34, 0.48], [P_FLOW_B, P_16_RISE]),
        arpPart(53, 4, 'Bridge arpeggio', [0.34, 0.48], [P_SPARSE, P_SPARSE, P_16_A, P_16_RISE]),
        arpPart(57, 8, 'Final Hook filigree', 0.42, pianoFinal),
        arpPart(65, 4, 'Outro arpeggio', [0.38, 0.28], [P_FLOW_A, P_FLOW_B, P_QUARTER, P_QUARTER]),
      ],
    },
    {
      name: 'Meta Nylon Guitar',
      instrument: 'meta-nylon-guitar',
      volume: 0.95,
      pan: -0.2,
      reverb: 0.34,
      parts: [
        arpPart(13, 8, 'Verse nylon arpeggio', 0.42, [N_VA, N_VB, N_VA, N_VB, N_VA, N_VB, N_VA, N_VB], NYLON_ARP),
        nylonComp(5, 8, 'Hook nylon comp', 0.5, [N_HA, N_HA, N_HB, N_HA, N_HA, N_HB, N_HA, N_HA]),
        nylonComp(25, 8, 'Hook 2 nylon comp', 0.54, [N_K2A, N_K2B, N_K2A, N_K2B, N_K2A, N_K2B, N_K2A, N_K2B]),
        arpPart(33, 4, 'Interlude nylon calls', 0.44, [N_FLOW, null, N_FLOW, null], NYLON_ARP),
        arpPart(49, 4, 'Bridge nylon arpeggio', [0.38, 0.44], [N_VA, N_VB, N_VA, N_VB], NYLON_ARP),
        nylonComp(57, 8, 'Final Hook nylon skank', 0.58, [N_FA, N_FB, N_FA, N_FB, N_FA, N_FB, N_FA, N_FB]),
        nylonComp(65, 2, 'Outro nylon comp', 0.48, [N_HA, N_HB]),
        arpPart(69, 4, 'Outro nylon arpeggio', [0.44, 0.34], [N_VA, N_VB, N_VA, N_VB], NYLON_ARP),
      ],
    },
    {
      name: 'Silk Strings',
      instrument: 'silk-strings',
      volume: 1.1,
      pan: -0.06,
      reverb: 0.48,
      parts: [
        stringsPart(23, 2, 'Pre-Hook strings', [0.4, 0.48], 3),
        stringsPart(25, 8, 'Hook 2 strings', 0.46, 3),
        stringsPart(47, 2, 'Pre-Hook 2 strings', [0.42, 0.5], 3),
        stringsPart(55, 2, 'Bridge strings', [0.42, 0.52], 3),
        stringsPart(57, 8, 'Final Hook strings', 0.52, 3),
        finalStringLine(),
        stringsPart(65, 4, 'Outro strings', [0.44, 0.38], 3),
      ],
    },
  ],
  sections: [
    { name: 'Intro', kind: 'intro', start_bar: 1, length_bars: 4 },
    { name: 'Hook', kind: 'chorus', start_bar: 5, length_bars: 8 },
    { name: 'Verse', kind: 'verse', start_bar: 13, length_bars: 8 },
    { name: 'Pre-Hook', kind: 'prechorus', start_bar: 21, length_bars: 4 },
    { name: 'Hook 2', kind: 'chorus', start_bar: 25, length_bars: 8 },
    { name: 'Interlude', kind: 'breakdown', start_bar: 33, length_bars: 4 },
    { name: 'Verse 2 — Rap space', kind: 'verse', start_bar: 37, length_bars: 8 },
    { name: 'Pre-Hook 2', kind: 'prechorus', start_bar: 45, length_bars: 4 },
    { name: 'Bridge', kind: 'bridge', start_bar: 49, length_bars: 8 },
    { name: 'Final Hook', kind: 'chorus', start_bar: 57, length_bars: 8 },
    { name: 'Outro', kind: 'outro', start_bar: 65, length_bars: 8 },
  ],
  notes: [
    {
      on: { section: 0 },
      text: '**After Hours** is a 72-bar late-night R&B arrangement in D minor at 84 BPM — about three and a half minutes. The home loop is **Dm9 · Bbmaj7 · Fmaj7 · Cadd9**; pre-hooks, bridge and outro add passing chords (Gm9, Asus4 → A7, Em7b5) to turn the loop around. No lyrics or lead melody are written: the top line is yours. Start with a Hook, then put your own words over the verses.',
    },
    {
      on: { track: 0 },
      text: '**Velvet Keys** is the syncopated EP comp: short, off-beat chord hits in three-note rootless voicings rather than whole-bar blocks. It is sparse in the intro and verses, pushes through the pre-hooks and bridge, and follows every passing chord (Asus4 → A7 included).',
    },
    {
      on: { track: 1 },
      text: '**Aurora Pad** is the light sustained bed under the comping: three long notes per chord, present in the Intro, Hook, Verse, Hook 2, Final Hook and Outro. It follows the turnarounds and sits out the Pre-Hooks, Interlude, Bridge and Rap space so those stay open.',
    },
    {
      on: { track: 2 },
      text: '**Finger Bass** plays a fingered R&B line around the roots D2 → Bb1 → F1 → C2: octave pops, fifths, colour tones (7ths / 9th) and short ghost notes, with chromatic approach notes into the next bar. It enters at bar 3, thins out to a sparse syncopated line in the Rap space, builds through the pre-hooks, and walks the bridge home.',
    },
    {
      on: { track: 3 },
      text: '**Studio Kit**, 84 BPM half-time: kick on 1 and 3, snare on 3, eighth hats with a late open hat; bar B adds a late kick and ghost snare, and every fourth bar ends in a tom fill. The Intro is a four-bar build, Hook 2 and the Final Hook add a half-note ride, Pre-Hooks and Bridge end in snare rolls, the Final Hook adds clap and crashes, and the Outro winds back down.',
    },
    {
      on: { track: 4 },
      text: '**Glass Pluck** answers only in the gaps: 3–5 chord tones in the last two bars of each phrase, so bars 1–2 stay free for your voice. The Hook motif (A–C–D–E) grows in Hook 2 and the Final Hook. It never plays in the Rap space.',
    },
    {
      on: { track: 5 },
      text: '**Meta Piano** is the recorded upright filigree: a 2-bar Intro arpeggio, flowing 8th-note broken chords in the second half of Hook 2, 16th-note sparkle in the second half of the Final Hook, rising runs to finish both Pre-Hooks, a Bridge run, high Interlude echoes and a thinning Outro. Soft in the mix, high above the keys; its factory samples are bundled, so it works offline.',
    },
    {
      on: { track: 6 },
      text: '**Meta Nylon Guitar** is the CC0 recorded nylon guitar: soft quarter-note broken chords in the Verse, off-beat R&B comping in the hooks, answered calls in the Interlude, a gentle 4-bar Bridge arpeggio, a syncopated Final Hook skank and an Outro that fades from comping to arpeggio. Its bundled factory samples load in the background at startup and work offline.',
    },
    {
      on: { track: 7 },
      text: '**Silk Strings** is the lush lift: a two-bar swell to finish each Pre-Hook, three-part chords across Hook 2, the last two bars of the Bridge, the Final Hook with a slow one-note-per-bar counter-line, and the first half of the Outro. It sits out the Intro, both verses, the Interlude and the Rap space.',
    },
    {
      on: { section: 2 },
      text: '**Verse — your space:** the arrangement thins to keys, pad, nylon arpeggio, bass and a light kit, with one Glass Pluck answer in the last four bars. Piano and strings stay out. Write your own words and melody here.',
    },
    {
      on: { section: 4 },
      text: '**Pre-Hook lift:** the last two bars turn the loop around — Dm9 · Bbmaj7 · **Gm9 · Asus4 → A7** — while the piano climbs, the strings swell and the kit rolls into Hook 2.',
    },
    {
      on: { section: 6 },
      text: '**Rap space:** pad, strings, piano, nylon and Glass Pluck drop out. Only Velvet Keys (two soft hits a bar), a sparse syncopated Finger Bass and the rim-and-hat kit groove remain — room for your bars. Nothing here is a vocal melody.',
    },
    {
      on: { section: 8 },
      text: '**Bridge:** eight bars of new chords — Dm9 · Bbmaj7 · Gm9 · Asus4 · Bbmaj7 · Cadd9 · Em7b5 · Asus4 → A7. The kit strips back to kick, rim and hats and rebuilds in waves (snare, then rolls) under growing piano and a nylon arpeggio; strings join for the last two bars, handing over to the Final Hook.',
    },
    {
      on: { section: 9 },
      text: '**Final Hook:** the full eight-track palette — half-note ride, clap, crashes and tom fills; flowing Meta Piano that turns to 16ths in the last four bars; nylon skank; three-part Silk Strings with a slow counter-line; the Glass Pluck motif; and the busiest Finger Bass line of the song.',
    },
    {
      on: { section: 10 },
      text: '**Outro:** the groove steps back down through Hook and Verse patterns, then the last bars settle on Dm9 · Bbmaj7 · Gm9 · Asus4 → A7 so the 72-bar loop turns cleanly back to bar 1.',
    },
  ],
  loop: [1, AFTER_HOURS_BARS + 1],
};
