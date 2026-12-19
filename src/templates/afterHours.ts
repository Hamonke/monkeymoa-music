// After Hours — a 72-bar late-night R&B sketch in D minor at 84 BPM.
// Four-bar loop, one chord per bar: Dm9 | Bbmaj7 | Fmaj7 | Cadd9.
// No lyrics and no lead melody: the top line is left for the user. The Glass Pluck only plays
// short answers built from the chord tones, in the gaps between phrases.
import type { NoteSpec, PartSpec, SongPlan } from '../generate/plan';

export const AFTER_HOURS_CHORDS = ['Dm9', 'Bbmaj7', 'Fmaj7', 'Cadd9'] as const;
export const AFTER_HOURS_BASS_ROOTS = ['D2', 'Bb1', 'F1', 'C2'] as const;
export const AFTER_HOURS_BARS = 72;

// ---------------------------------------------------------------- drums
// Every grid is 16 steps = one bar of sixteenth notes (x = hit, X = accent, o = ghost, . = rest).
// The half-time hook is a two-bar groove: bar B adds a late kick and a ghost snare on the last 16th.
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
const V1: Grid = { kick: 'x.......x.......', snare: '........x.......', hihat: 'x...x...x...x...' };
const V2: Grid = { kick: 'x.......x.....x.', snare: '........x......o', hihat: 'x...x...x...x...', openhat: '..............o.' };
// Rap space: syncopated kick, rim on 2 and 4, off-beat hats — sparse on purpose.
const R1: Grid = { kick: 'x.....x.x.......', snare: '........x.......', hihat: '..x...x...x...x.', rim: '....x.......x...' };
const R2: Grid = { kick: 'x.....x.x.....x.', snare: '........x......o', hihat: '..x...x...x...x.', rim: '....x.......x...' };
const B1: Grid = { kick: 'x.......x.......', rim: '....x.......x...', hihat: '..x...x...x...x.' };
const B2: Grid = { kick: 'x.......x.......', rim: '....x.......x...', hihat: '..x...x...x...x.', snare: '........x.....x.' };

export const AFTER_HOURS_DRUMS: Record<'hook' | 'verse' | 'preHook' | 'hook2' | 'rap' | 'preHook2' | 'bridge' | 'finalHook', { start: number; bars: number; name: string; pattern: Grid }> = {
  hook: { start: 5, bars: 8, name: 'Half-time hook', pattern: grid({ ...H1, crash: 'X...............' }, H2, H1, H2, H1, H2, H1, H2) },
  verse: { start: 13, bars: 8, name: 'Verse groove', pattern: grid(V1, V2, V1, V2, V1, V2, V1, V2) },
  preHook: { start: 21, bars: 4, name: 'Pre-hook lift', pattern: grid(V1, V2, H1, H2) },
  hook2: { start: 25, bars: 8, name: 'Second hook', pattern: grid(H1, H2, H1, H2, H1, H2, H1, H2) },
  rap: { start: 37, bars: 8, name: 'Rap space', pattern: grid(R1, R2, R1, R2, R1, R2, R1, R2) },
  preHook2: { start: 45, bars: 4, name: 'Second pre-hook lift', pattern: grid(V1, V2, H1, H2) },
  bridge: { start: 49, bars: 8, name: 'Bridge build', pattern: grid(B1, B1, B1, B2, B1, B2, B1, B2) },
  finalHook: { start: 57, bars: 8, name: 'Final hook', pattern: grid({ ...H1, crash: 'X...............', clap: '........x.......' }, { ...H2, clap: '........x.......' }, { ...H1, clap: '........x.......' }, { ...H2, clap: '........x.......' }, { ...H1, clap: '........x.......' }, { ...H2, clap: '........x.......' }, { ...H1, clap: '........x.......' }, { ...H2, clap: '........x.......' }) },
};

// ---------------------------------------------------------------- chords, bass, answers

/** One bar per chord, starting at an absolute 1-based bar (all sections start on the loop's bar 1). */
const chordsFor = (startBar: number, bars: number) => Array.from({ length: bars }, (_, i) => AFTER_HOURS_CHORDS[(startBar - 1 + i) % 4]);

const chordsPart = (startBar: number, bars: number, velocity: number, name: string): PartSpec => ({
  type: 'chords',
  start_bar: startBar,
  chords: chordsFor(startBar, bars),
  beats_per_chord: 4,
  octave: 3,
  style: 'block',
  velocity,
  name,
});

const rootAt = (bar: number) => AFTER_HOURS_BASS_ROOTS[(((bar - 1) % 4) + 4) % 4];

/** Root for ~3.4 beats, then (optionally) a short pickup into the next bar's root. */
const bassPart = (startBar: number, bars: number, name: string, main: number, opts: { pickup?: boolean; pick?: number; gate?: number } = {}): PartSpec => {
  const notes: NoteSpec[] = [];
  const gate = opts.gate ?? 3.35;
  for (let i = 0; i < bars; i++) {
    const bar = startBar + i;
    notes.push({ pitch: rootAt(bar), start: i * 4, duration: gate, velocity: main });
    if (opts.pickup) notes.push({ pitch: rootAt(bar + 1), start: i * 4 + 3.5, duration: 0.45, velocity: opts.pick ?? 0.56 });
  }
  return { type: 'notes', start_bar: startBar, length_bars: bars, notes, name };
};

/** Beat positions are relative to the 4-bar pluck part that starts on the loop's first bar (Dm9). */
const pluckPart = (startBar: number, notes: NoteSpec[], name: string): PartSpec => ({ type: 'notes', start_bar: startBar, length_bars: 4, notes, name });
const p = (pitch: string, start: number, duration: number, velocity: number): NoteSpec => ({ pitch, start, duration, velocity });

// Each phrase is 3–5 gentle chord tones in the last two bars of a loop: bars 1–2 stay open for a voice.
// Bar 3 is Fmaj7 (F A C E), bar 4 is Cadd9 (C E G D).
const PLUCK = {
  hookA: [p('A4', 10, 0.75, 0.42), p('C5', 11, 0.75, 0.44), p('D5', 12.5, 1, 0.5), p('E5', 14, 1.5, 0.45)],
  hookB: [p('E5', 9.5, 0.5, 0.44), p('C5', 10.5, 0.75, 0.42), p('G4', 13, 1.25, 0.45), p('D5', 15, 0.75, 0.44)],
  verse: [p('C5', 10, 0.75, 0.42), p('A4', 11.25, 0.75, 0.4), p('G4', 13, 1.25, 0.42), p('D5', 14.75, 0.75, 0.42)],
  bridge: [p('A4', 9, 0.5, 0.43), p('C5', 10, 0.5, 0.45), p('E5', 11, 0.75, 0.46), p('D5', 13, 1, 0.46), p('G4', 14.75, 0.75, 0.42)],
  finalB: [p('E5', 9.5, 0.5, 0.46), p('C5', 10.5, 0.75, 0.44), p('A4', 11.5, 0.5, 0.42), p('D5', 13, 0.75, 0.46), p('G4', 14.5, 1.25, 0.42)],
  outro: [p('A4', 9.5, 0.7, 0.4), p('C5', 10.5, 0.7, 0.42), p('E5', 13, 2, 0.44)],
};

// The bridge bass holds each root, then adds one pickup on the last half-beat to pull into the Final Hook.
const bridgeBassBase = bassPart(49, 8, 'Bridge', 0.76) as Extract<PartSpec, { type: 'notes' }>;
const bridgeBass: PartSpec = {
  ...bridgeBassBase,
  notes: [...bridgeBassBase.notes, { pitch: rootAt(57), start: 31.5, duration: 0.45, velocity: 0.58 }],
};

const KEYS_SECTIONS = [
  [1, 4, 0.54, 'Intro'],
  [5, 8, 0.66, 'Hook'],
  [13, 8, 0.58, 'Verse'],
  [21, 4, 0.56, 'Pre-Hook'],
  [25, 8, 0.66, 'Hook 2'],
  [33, 4, 0.56, 'Interlude'],
  [37, 8, 0.5, 'Verse 2 — Rap space'],
  [45, 4, 0.54, 'Pre-Hook 2'],
  [49, 8, 0.56, 'Bridge'],
  [57, 8, 0.68, 'Final Hook'],
  [65, 8, 0.52, 'Outro'],
] as const;

const PAD_SECTIONS = [
  [1, 4, 0.42, 'Intro'],
  [5, 8, 0.5, 'Hook'],
  [13, 8, 0.4, 'Verse'],
  [21, 4, 0.44, 'Pre-Hook'],
  [25, 8, 0.5, 'Hook 2'],
  [33, 4, 0.48, 'Interlude'],
  [45, 4, 0.44, 'Pre-Hook 2'],
  [49, 8, 0.46, 'Bridge'],
  [57, 8, 0.52, 'Final Hook'],
  [65, 8, 0.44, 'Outro'],
] as const;

export const afterHours: SongPlan = {
  id: 'afterhours',
  name: 'After Hours',
  bpm: 84,
  key: 'Dm',
  tracks: [
    {
      name: 'Velvet Keys',
      instrument: 'velvet-keys',
      volume: 0.62,
      reverb: 0.35,
      parts: KEYS_SECTIONS.map(([start, bars, velocity, name]) => chordsPart(start, bars, velocity, name)),
    },
    {
      name: 'Aurora Pad',
      instrument: 'aurora-pad',
      volume: 0.5,
      reverb: 0.55,
      parts: PAD_SECTIONS.map(([start, bars, velocity, name]) => chordsPart(start, bars, velocity, name)),
    },
    {
      name: 'Finger Bass',
      instrument: 'finger-bass',
      volume: 0.72,
      reverb: 0.03,
      parts: [
        bassPart(5, 8, 'Hook', 0.84, { pickup: true, pick: 0.58 }),
        bassPart(13, 8, 'Verse', 0.78, { pickup: true, pick: 0.5 }),
        bassPart(21, 4, 'Pre-Hook', 0.76, { pickup: true, pick: 0.52 }),
        bassPart(25, 8, 'Hook 2', 0.84, { pickup: true, pick: 0.58 }),
        bassPart(33, 4, 'Interlude', 0.72, { gate: 3.7 }),
        bassPart(37, 8, 'Verse 2 — Rap space', 0.8, { gate: 3.6 }),
        bassPart(45, 4, 'Pre-Hook 2', 0.76, { pickup: true, pick: 0.52 }),
        bridgeBass,
        bassPart(57, 8, 'Final Hook', 0.86, { pickup: true, pick: 0.6 }),
        bassPart(65, 8, 'Outro', 0.74, { gate: 3.7 }),
      ],
    },
    {
      name: 'Studio Kit',
      instrument: 'kit-studio',
      kind: 'drums',
      volume: 0.78,
      reverb: 0.1,
      parts: (['hook', 'verse', 'preHook', 'hook2', 'rap', 'preHook2', 'bridge', 'finalHook'] as const).map((key): PartSpec => {
        const d = AFTER_HOURS_DRUMS[key];
        return { type: 'drums', start_bar: d.start, bars: d.bars, pattern: d.pattern, name: d.name };
      }),
    },
    {
      name: 'Glass Pluck',
      instrument: 'pluck',
      volume: 0.5,
      reverb: 0.42,
      pan: 0.12,
      parts: [
        pluckPart(5, PLUCK.hookA, 'Hook answer 1'),
        pluckPart(9, PLUCK.hookB, 'Hook answer 2'),
        pluckPart(17, PLUCK.verse, 'Verse answer'),
        pluckPart(25, PLUCK.hookA, 'Hook 2 answer 1'),
        pluckPart(29, PLUCK.hookB, 'Hook 2 answer 2'),
        pluckPart(33, PLUCK.bridge, 'Interlude answer'),
        pluckPart(49, PLUCK.bridge, 'Bridge answer 1'),
        pluckPart(53, PLUCK.bridge, 'Bridge answer 2'),
        pluckPart(57, PLUCK.hookB, 'Final hook answer 1'),
        pluckPart(61, PLUCK.finalB, 'Final hook answer 2'),
        pluckPart(65, PLUCK.outro, 'Outro answer 1'),
        pluckPart(69, PLUCK.outro, 'Outro answer 2'),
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
      text: '**After Hours** is a 72-bar late-night R&B sketch in D minor at 84 BPM — about three and a half minutes. The loop is **Dm9 · Bbmaj7 · Fmaj7 · Cadd9**, one bar each. No lyrics or lead melody are written: that top line is yours. Start with the Hook, then write your own words over the verses.',
    },
    {
      on: { track: 2 },
      text: 'Finger Bass plays the chord roots — D2 → Bb1 → F1 → C2 — for about three and a half beats, then a short pickup into the next root. It sits out the intro, holds long roots through the interlude and rap space, and builds through both pre-hooks.',
    },
    {
      on: { track: 3 },
      text: '**Half-time at 84 BPM:** kick on beat 1 and 3, snare on beat 3, eighth-note hats with an open hat on the last off-beat. The second bar adds a late kick and a ghost snare, so the two-bar groove breathes. The pre-hooks lift the kit into each hook; the final hook adds a clap and crash.',
    },
    {
      on: { section: 6 },
      text: '**Rap space:** the pad and Glass Pluck drop out and the kit switches to a syncopated kick, off-beat hats and rim on 2 and 4. More empty space between hits leaves room for your words.',
    },
    {
      on: { section: 8 },
      text: 'The 8-bar Bridge strips the beat to kick, rim and off-beat hats, then the snare returns in waves to lift into the Final Hook.',
    },
  ],
  loop: [1, AFTER_HOURS_BARS + 1],
};
