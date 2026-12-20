// After Hours: the built-in 84 BPM D minor R&B arrangement. Shape, harmony, voicing, drum patterns,
// arrangement contrast and a real applyPlan run.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { findDrum, parseChord, parsePitch } from '../music';
import type { PartSpec } from '../generate/plan';
import { useStore } from '../store';
import { commands } from '../commands';
import { applyPlan } from '../generate/apply';
import { t, useLang } from '../i18n';
import { presetById } from '../audio/instruments';
import { isFactoryPreset } from '../audio/factorySamples';
import { TEMPLATES } from './index';
import {
  AFTER_HOURS_BARS,
  AFTER_HOURS_BASS_ROOTS,
  AFTER_HOURS_CHORDS,
  AFTER_HOURS_DRUMS,
  AFTER_HOURS_HARMONY,
  AFTER_HOURS_TURNAROUNDS,
  afterHours,
  afterHoursChordAt,
  afterHoursChordsAtBar,
} from './afterHours';

type NotesPart = Extract<PartSpec, { type: 'notes' }>;
type DrumsPart = Extract<PartSpec, { type: 'drums' }>;
const isNotes = (p: PartSpec): p is NotesPart => p.type === 'notes';
const isDrums = (p: PartSpec): p is DrumsPart => p.type === 'drums';
const chordTones = (symbol: string) => new Set(parseChord(symbol, 4).map((n) => n % 12));
const chordAtBeat = (absoluteBeat: number) => {
  const bar = Math.floor(absoluteBeat / 4) + 1;
  return afterHoursChordAt(bar, absoluteBeat - (bar - 1) * 4);
};
const notesPart = (track: number, startBar: number): NotesPart => {
  const part = afterHours.tracks[track].parts.find((p): p is NotesPart => isNotes(p) && p.start_bar === startBar);
  if (!part) throw new Error(`no notes part at bar ${startBar} on ${afterHours.tracks[track].name}`);
  return part;
};
const partEndBar = (p: PartSpec): number =>
  p.type === 'drums' ? p.start_bar + p.bars : p.type === 'chords' ? p.start_bar + (p.chords.length * (p.beats_per_chord ?? 4)) / 4 : p.start_bar + p.length_bars;
const overlaps = (p: PartSpec, fromBar: number, toBar: number) => p.start_bar < toBar && partEndBar(p) > fromBar;
const partNoteCount = (p: PartSpec): number =>
  p.type === 'notes'
    ? p.notes.length
    : p.type === 'drums'
      ? Object.values(p.pattern).reduce((sum, steps) => sum + [...steps].filter((c) => 'xXo'.includes(c)).length, 0)
      : p.chords.reduce((sum, c) => sum + parseChord(c, p.octave ?? 3).length, 0);
/** Every note event in the plan whose start falls in [fromBar, toBar). */
const planNoteCount = (fromBar: number, toBar: number): number => {
  const fromBeat = (fromBar - 1) * 4;
  const toBeat = (toBar - 1) * 4;
  const inside = (beat: number) => beat >= fromBeat - 1e-6 && beat < toBeat - 1e-6;
  let count = 0;
  for (const track of afterHours.tracks) {
    for (const p of track.parts) {
      if (p.type === 'notes') {
        for (const n of p.notes) if (inside((p.start_bar - 1) * 4 + n.start)) count++;
      } else if (p.type === 'drums') {
        for (const steps of Object.values(p.pattern)) {
          for (let i = 0; i < steps.length; i++) {
            if (!'xXo'.includes(steps[i])) continue;
            if (inside((p.start_bar - 1) * 4 + Math.floor(i / 16) * 4 + (i % 16) * 0.25)) count++;
          }
        }
      }
    }
  }
  return count;
};

const TRACKS = [
  ['Velvet Keys', 'velvet-keys', 'instrument'],
  ['Aurora Pad', 'aurora-pad', 'instrument'],
  ['Finger Bass', 'finger-bass', 'instrument'],
  ['Studio Kit', 'kit-studio', 'drums'],
  ['Glass Pluck', 'pluck', 'instrument'],
  ['Meta Piano', 'meta-piano', 'instrument'],
  ['Meta Nylon Guitar', 'meta-nylon-guitar', 'instrument'],
  ['Silk Strings', 'silk-strings', 'instrument'],
] as const;

const SECTIONS = [
  ['Intro', 'intro', 1, 4],
  ['Hook', 'chorus', 5, 8],
  ['Verse', 'verse', 13, 8],
  ['Pre-Hook', 'prechorus', 21, 4],
  ['Hook 2', 'chorus', 25, 8],
  ['Interlude', 'breakdown', 33, 4],
  ['Verse 2 — Rap space', 'verse', 37, 8],
  ['Pre-Hook 2', 'prechorus', 45, 4],
  ['Bridge', 'bridge', 49, 8],
  ['Final Hook', 'chorus', 57, 8],
  ['Outro', 'outro', 65, 8],
] as const;

describe('After Hours template', () => {
  afterEach(() => useLang.setState({ lang: 'en' }));

  beforeEach(() => {
    commands.new_project({ name: 'T' });
    useStore.setState({ past: [], future: [], activeTransaction: null });
  });

  it('is the first Example song, with the agreed name, emoji, tempo and key', () => {
    expect(TEMPLATES[0]).toMatchObject({ id: 'afterhours', emoji: '🌙' });
    expect(TEMPLATES[0].plan).toBe(afterHours);
    expect(afterHours).toMatchObject({ id: 'afterhours', name: 'After Hours', bpm: 84, key: 'Dm' });
  });

  it('lives in Example songs and has no separate Welcome-screen button', () => {
    const welcome = readFileSync(new URL('../components/Welcome.tsx', import.meta.url), 'utf8');
    expect(welcome).not.toContain('welcome-afterhours');
    expect(welcome).not.toContain("openTemplate('afterhours')");
    expect(welcome).toContain('TemplateGallery');
  });

  it('has English and Italian labels for the Example songs gallery card, now with eight tracks', () => {
    expect(t('tpl.afterhours')).toBe('After Hours');
    expect(t('tpl.afterhours.sub')).toContain('R&B');
    expect(t('tpl.afterhours.sub')).toContain('eight tracks');
    useLang.setState({ lang: 'it' });
    expect(t('tpl.afterhours')).toBe('After Hours');
    expect(t('tpl.afterhours.sub')).toContain('R&B');
    expect(t('tpl.afterhours.sub')).toContain('otto tracce');
  });

  it('has the eight-track late-night palette and a 72-bar arrangement that adds up', () => {
    expect(afterHours.tracks.map((t) => [t.name, t.instrument, t.kind ?? 'instrument'])).toEqual(TRACKS);
    const [keys, pad, bass, drums, pluck, piano, nylon, strings] = afterHours.tracks;
    expect(keys.volume).toBeCloseTo(1.35);
    expect(keys.reverb).toBeCloseTo(0.3);
    expect(pad.volume).toBeCloseTo(1.0);
    expect(pad.reverb!).toBeGreaterThan(keys.reverb!);
    expect(bass.volume).toBeCloseTo(0.5);
    expect(drums.volume!).toBeCloseTo(0.58);
    expect(pluck.volume!).toBeCloseTo(1.1);
    for (const t of afterHours.tracks) {
      expect(t.volume!, t.name).toBeGreaterThan(0.2);
      expect(t.volume!, t.name).toBeLessThanOrEqual(1.6);
      expect(presetById(t.instrument), t.instrument).toBeTruthy();
    }
    // Three new real-instrument layers, each with its own fader and pan position.
    expect([piano.instrument, nylon.instrument, strings.instrument]).toEqual(['meta-piano', 'meta-nylon-guitar', 'silk-strings']);
    expect([piano.volume, nylon.volume, strings.volume]).toEqual([1.15, 0.95, 1.1]);
    expect(new Set(afterHours.tracks.map((t) => t.pan ?? 0)).size).toBeGreaterThanOrEqual(5);
    expect(strings.reverb!).toBeGreaterThan(piano.reverb!);
    // Both recorded Meta instruments are bundled factory samples (preloaded, offline-safe).
    expect(isFactoryPreset(piano.instrument)).toBe(true);
    expect(isFactoryPreset(nylon.instrument)).toBe(true);
    expect(presetById('meta-piano')!.factory!.zones.length).toBeGreaterThan(0);
    expect(presetById('meta-nylon-guitar')!.factory!.zones.length).toBeGreaterThan(0);
    expect(isFactoryPreset(strings.instrument)).toBe(false);

    const sections = afterHours.sections!;
    expect(sections.map((s) => [s.name, s.kind, s.start_bar, s.length_bars])).toEqual(SECTIONS);
    let at = 1;
    for (const s of sections) {
      expect(s.start_bar, s.name).toBe(at);
      at += s.length_bars;
    }
    expect(at - 1).toBe(AFTER_HOURS_BARS);
    expect(afterHours.loop).toEqual([1, AFTER_HOURS_BARS + 1]);

    // Every part stays inside the 72 bars and is seeded with real notes (no empty shells).
    for (const track of afterHours.tracks) {
      expect(track.parts.length, track.name).toBeGreaterThanOrEqual(6);
      for (const p of track.parts) {
        expect(p.start_bar, `${track.name} ${p.name}`).toBeGreaterThanOrEqual(1);
        expect(partEndBar(p), `${track.name} ${p.name}`).toBeLessThanOrEqual(AFTER_HOURS_BARS + 1 + 1e-9);
        expect(partNoteCount(p), `${track.name} ${p.name}`).toBeGreaterThan(0);
      }
    }
    expect(afterHours.tracks.reduce((sum, t) => sum + t.parts.length, 0)).toBe(74);
  });

  it('writes no lyrics and no lead vocal melody — the top line is left for the user', () => {
    expect(afterHours.lyrics).toBeUndefined();
    for (const t of afterHours.tracks) expect(t.name.toLowerCase()).not.toContain('vocal');
    expect(afterHours.notes?.some((n) => /no lyrics|your own words|your voice/i.test(n.text))).toBe(true);
    for (const t of afterHours.tracks) expect(['vox-lead', 'neon-lead', 'sync-lead']).not.toContain(t.instrument);
  });

  it('keeps the D minor four-bar loop and spends passing chords only on the pre-hooks, bridge and outro', () => {
    expect([...AFTER_HOURS_CHORDS]).toEqual(['Dm9', 'Bbmaj7', 'Fmaj7', 'Cadd9']);
    expect(AFTER_HOURS_HARMONY).toHaveLength(72);
    for (const bar of AFTER_HOURS_HARMONY) for (const symbol of bar) expect(() => parseChord(symbol, 3)).not.toThrow();
    expect(new Set(AFTER_HOURS_HARMONY.flat()).size).toBe(8);
    expect(new Set(AFTER_HOURS_HARMONY.flat())).toEqual(new Set(['Dm9', 'Bbmaj7', 'Fmaj7', 'Cadd9', 'Gm9', 'Asus4', 'A7', 'Em7b5']));
    expect(Object.keys(AFTER_HOURS_TURNAROUNDS).map(Number)).toEqual([23, 24, 47, 48, 51, 52, 53, 54, 55, 56, 71, 72]);

    const sectionAt = (bar: number) => afterHours.sections!.find((s) => bar >= s.start_bar && bar < s.start_bar + s.length_bars)!;
    for (const s of afterHours.sections!.filter((x) => ['Hook', 'Verse', 'Hook 2', 'Verse 2 — Rap space', 'Final Hook'].includes(x.name))) {
      for (let b = s.start_bar; b < s.start_bar + s.length_bars; b++) expect(afterHoursChordsAtBar(b), `${s.name} bar ${b}`).toEqual([AFTER_HOURS_CHORDS[(b - 1) % 4]]);
    }
    for (const bar of Object.keys(AFTER_HOURS_TURNAROUNDS).map(Number)) {
      expect(['Pre-Hook', 'Pre-Hook 2', 'Bridge', 'Outro'], `bar ${bar}`).toContain(sectionAt(bar).name);
      expect(afterHoursChordsAtBar(bar), `bar ${bar}`).not.toEqual([AFTER_HOURS_CHORDS[(bar - 1) % 4]]);
    }
    expect([21, 22, 23, 24].map((b) => afterHoursChordsAtBar(b))).toEqual([['Dm9'], ['Bbmaj7'], ['Gm9'], ['Asus4', 'A7']]);
    expect([49, 50, 51, 52, 53, 54, 55, 56].map((b) => afterHoursChordsAtBar(b))).toEqual([
      ['Dm9'], ['Bbmaj7'], ['Gm9'], ['Asus4'], ['Bbmaj7'], ['Cadd9'], ['Em7b5'], ['Asus4', 'A7'],
    ]);
    expect(afterHoursChordAt(24, 0)).toBe('Asus4');
    expect(afterHoursChordAt(24, 2)).toBe('A7');
    expect(afterHoursChordAt(24, 3.99)).toBe('A7');
    expect(afterHoursChordAt(52, 3)).toBe('Asus4');

    // The Aurora Pad is a light three-note bed: Intro, Hook, Verse, Hook 2, Final Hook and Outro, never the Rap space.
    const padParts = afterHours.tracks[1].parts;
    expect(padParts.map((p) => p.start_bar)).toEqual([1, 5, 13, 25, 57, 65]);
    expect(padParts.every((p) => isNotes(p))).toBe(true);
    for (const part of padParts) expect(overlaps(part, 37, 45), `${part.name} stays out of the rap space`).toBe(false);
    expect(padParts.some((p) => overlaps(p, 21, 25) || overlaps(p, 45, 49) || overlaps(p, 49, 57) || overlaps(p, 33, 37)), 'pad sits out pre-hooks, bridge, interlude').toBe(false);
    // each pad chord is three chord tones (one three-note chord per bar, or per half-bar in a turnaround)
    for (const part of padParts.filter(isNotes)) {
      for (let b = 0; b < part.length_bars; b++) {
        const first = part.notes.filter((n) => n.start >= b * 4 - 1e-6 && n.start < b * 4 + 0.01);
        expect(new Set(first.map((n) => parsePitch(n.pitch) % 12)).size, `${part.name} bar ${part.start_bar + b}`).toBe(3);
      }
    }
  });

  it('voices every comping, pad, arpeggio and string note as a chord tone of the harmony underneath', () => {
    let checked = 0;
    for (const track of afterHours.tracks) {
      if (track.instrument === 'finger-bass' || track.kind === 'drums') continue;
      for (const part of track.parts.filter(isNotes)) {
        for (const n of part.notes) {
          expect(n.start, `${track.name} ${part.name} start`).toBeGreaterThanOrEqual(0);
          expect(n.start + (n.duration ?? 1), `${track.name} ${part.name} end`).toBeLessThanOrEqual(part.length_bars * 4 + 1e-9);
          expect(n.velocity!, `${track.name} ${part.name} velocity`).toBeGreaterThan(0.1);
          expect(n.velocity!, `${track.name} ${part.name} velocity`).toBeLessThanOrEqual(0.95);
          const abs = (part.start_bar - 1) * 4 + n.start;
          const bar = Math.floor(abs / 4) + 1;
          const chord = chordAtBeat(abs);
          expect(chordTones(chord).has(parsePitch(n.pitch) % 12), `${track.name} ${part.name} ${n.pitch} over ${chord} (bar ${bar})`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1400);
    // The keys comping is in three-note rootless voicings, not single-note plinks or dense five-finger blocks.
    for (const part of afterHours.tracks[0].parts) {
      const firstBeat = (part as NotesPart).notes.filter((n) => n.start < 0.01);
      expect(firstBeat.length, `${part.name} chord at bar ${part.start_bar}`).toBe(3);
      expect(new Set(firstBeat.map((n) => parsePitch(n.pitch) % 12)).size, `${part.name} chord at bar ${part.start_bar}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('plays a syncopated finger-bass line with octaves, colour tones and ghost notes on every root', () => {
    expect([...AFTER_HOURS_BASS_ROOTS]).toEqual(['D2', 'Bb1', 'F1', 'C2']);
    const bass = afterHours.tracks[2];
    const parts = bass.parts.filter(isNotes);
    expect(parts).toHaveLength(11);
    for (const part of parts) {
      for (let b = 0; b < part.length_bars; b++) {
        const bar = part.start_bar + b;
        const inBar = part.notes.filter((n) => n.start >= b * 4 - 1e-6 && n.start < (b + 1) * 4 - 1e-6).sort((a, c) => a.start - c.start);
        expect(inBar.length, `${part.name} bar ${bar} has bass`).toBeGreaterThan(0);
        expect(inBar[0].start, `${part.name} bar ${bar} lands on the downbeat`).toBeCloseTo(b * 4, 6);
        const rootPc = parseChord(afterHoursChordsAtBar(bar)[0], 3)[0] % 12;
        expect(parsePitch(inBar[0].pitch) % 12, `${part.name} bar ${bar} root`).toBe(rootPc);
        for (const n of inBar) expect(n.start + (n.duration ?? 1), `${part.name} bar ${bar} stays in the bar`).toBeLessThanOrEqual((b + 1) * 4 + 1e-9);
      }
    }

    const hook = notesPart(2, 5);
    expect(hook.length_bars).toBe(8);
    expect(hook.notes.length).toBeGreaterThanOrEqual(38);
    const firstBar = hook.notes.filter((n) => n.start < 4);
    const pitches = firstBar.map((n) => parsePitch(n.pitch));
    expect(Math.max(...pitches) - Math.min(...pitches), 'octave jump').toBeGreaterThanOrEqual(12);
    expect(pitches, 'Dm9 colour tone C3').toContain(48);
    expect(firstBar.some((n) => n.start > 0 && n.start % 1 !== 0), 'syncopated hit').toBe(true);
    expect(hook.notes.some((n) => n.duration! <= 0.25 && n.velocity! < 0.5), 'ghost note').toBe(true);

    const hook2 = notesPart(2, 25);
    const finalHook = notesPart(2, 57);
    const rap = notesPart(2, 37);
    const bridge = notesPart(2, 49);
    expect(hook2.notes.length).toBeGreaterThan(hook.notes.length);
    expect(finalHook.notes.length).toBeGreaterThan(hook2.notes.length);
    expect(rap.notes.length / 8, 'rap space is sparse').toBeLessThanOrEqual(5.5);
    expect(rap.notes.length).toBeLessThan(hook.notes.length * 0.75);
    expect(new Set(rap.notes.map((n) => parsePitch(n.pitch))).size).toBeGreaterThanOrEqual(3);
    const bridgeFirstBar = bridge.notes.filter((n) => n.start < 4);
    const bridgeLastBar = bridge.notes.filter((n) => n.start >= 28);
    expect(bridgeFirstBar.length).toBeLessThanOrEqual(3);
    expect(bridgeLastBar.length).toBeGreaterThan(bridgeFirstBar.length);
    expect(bridgeLastBar[bridgeLastBar.length - 1].start).toBeCloseTo(31.75, 6);
  });

  it('builds the Studio Kit across the arrangement: intro, half-time hooks with fills, ride, breakdown, rap, bridge, clap/crash finale, outro', () => {
    const kit = afterHours.tracks[3];
    expect(kit.parts).toHaveLength(11);
    expect(Object.keys(AFTER_HOURS_DRUMS)).toEqual(['intro', 'hook', 'verse', 'preHook', 'hook2', 'interlude', 'rap', 'preHook2', 'bridge', 'finalHook', 'outro']);
    for (const part of kit.parts) {
      if (!isDrums(part)) throw new Error(`${part.name} is not a drum part`);
      expect(part.bars * 16, part.name).toBeGreaterThan(0);
      for (const [piece, steps] of Object.entries(part.pattern)) {
        expect(findDrum(piece), `${part.name} piece ${piece}`).toBeTruthy();
        expect(steps.length, `${part.name} ${piece}`).toBe(part.bars * 16);
        expect(steps, `${part.name} ${piece}`).toMatch(/^[xXo.\-]+$/);
      }
    }
    const bars = (s: string, n: number) => Array.from({ length: n }, (_, i) => s.slice(i * 16, i * 16 + 16));
    const hits = (d: (typeof AFTER_HOURS_DRUMS)[keyof typeof AFTER_HOURS_DRUMS]) => Object.values(d.pattern).reduce((sum, steps) => sum + [...steps].filter((c) => 'xXo'.includes(c)).length, 0);

    const hook = AFTER_HOURS_DRUMS.hook;
    expect(hook.bars).toBe(8);
    for (const piece of ['kick', 'snare', 'hihat', 'openhat', 'crash', 'lowtom', 'midtom', 'hightom'] as const) expect(hook.pattern[piece], piece).toBeDefined();
    const kicks = bars(hook.pattern.kick, hook.bars);
    expect(new Set(kicks).size).toBeGreaterThan(1);
    expect(kicks[1][14]).toBe('x');
    for (const bar of bars(hook.pattern.snare, hook.bars)) expect(bar.slice(0, 8)).toBe('........');
    expect(bars(hook.pattern.snare, hook.bars)[0][8]).toBe('x');
    expect(bars(hook.pattern.snare, hook.bars)[1][15]).toBe('o');
    expect(bars(hook.pattern.hightom, hook.bars)[3][15], 'bar 4 tom fill').toBe('x');

    const intro = AFTER_HOURS_DRUMS.intro;
    expect(intro.bars).toBe(4);
    expect(intro.pattern.hihat.slice(0, 16)).toContain('o');
    expect(intro.pattern.kick?.slice(0, 32)).toBe('.'.repeat(32));
    expect(intro.pattern.kick!.slice(32, 48)).toContain('o');
    expect(intro.pattern.snare!.slice(48, 64)).toContain('X');
    const outro = AFTER_HOURS_DRUMS.outro;
    expect(outro.bars).toBe(8);
    expect(outro.pattern.ride).toBeUndefined();
    expect(hits(outro)).toBeLessThan(hits(AFTER_HOURS_DRUMS.finalHook));

    expect(AFTER_HOURS_DRUMS.hook2.pattern.ride).toBeDefined();
    expect(hook.pattern.ride).toBeUndefined();
    expect(hits(AFTER_HOURS_DRUMS.hook2)).toBeGreaterThan(hits(hook));
    const finalHook = AFTER_HOURS_DRUMS.finalHook;
    expect(finalHook.bars).toBe(8);
    expect(finalHook.pattern.clap).toBeDefined();
    expect(finalHook.pattern.ride).toBeDefined();
    expect(finalHook.pattern.crash.slice(0, 16)).toBe('X...............');
    expect(finalHook.pattern.crash.slice(64, 80)).toBe('X...............');
    expect(hits(finalHook)).toBeGreaterThan(hits(AFTER_HOURS_DRUMS.hook2));
    expect(bars(finalHook.pattern.clap, finalHook.bars).every((b) => b[8] === 'x')).toBe(true);

    const rap = AFTER_HOURS_DRUMS.rap;
    expect(rap.pattern.rim).toBeDefined();
    expect(rap.pattern.hihat.startsWith('..x')).toBe(true);
    expect(rap.pattern.crash).toBeUndefined();
    expect(rap.pattern.ride).toBeUndefined();
    expect(rap.pattern.lowtom).toBeUndefined();
    expect(rap.pattern.kick!.slice(0, 16)).toBe('x.....x.x.......');
    expect(hits(rap)).toBeLessThan(hits(hook));

    const bridge = AFTER_HOURS_DRUMS.bridge;
    expect(bridge.pattern.snare.slice(0, 64)).toBe('.'.repeat(64));
    expect(bridge.pattern.snare.slice(64, 80)).toBe('........x.......');
    expect(bridge.pattern.snare.slice(127)).toBe('X');
    expect(bridge.pattern.hightom).toBeUndefined();
  });

  it('answers with 3–5 gentle Glass Pluck chord tones in the last two bars, and never in the rap space', () => {
    const pluck = afterHours.tracks[4];
    expect(pluck.instrument).toBe('pluck');
    let total = 0;
    for (const part of pluck.parts.filter(isNotes)) {
      expect(part.length_bars).toBe(4);
      expect(part.notes.length, part.name).toBeGreaterThanOrEqual(3);
      expect(part.notes.length, part.name).toBeLessThanOrEqual(5);
      total += part.notes.length;
      for (const n of part.notes) {
        expect(n.velocity!, `${part.name} velocity`).toBeLessThanOrEqual(0.55);
        expect(n.velocity!).toBeGreaterThanOrEqual(0.38);
        expect(n.start, `${part.name} leaves bars 1–2 open`).toBeGreaterThanOrEqual(8);
        expect(n.start + (n.duration ?? 1)).toBeLessThanOrEqual(16 + 1e-9);
        const chord = chordAtBeat((part.start_bar - 1) * 4 + n.start);
        expect(chordTones(chord).has(parsePitch(n.pitch) % 12), `${part.name} ${n.pitch} over ${chord}`).toBe(true);
      }
      expect(new Set(part.notes.map((n) => n.pitch)).size).toBeGreaterThanOrEqual(3);
    }
    expect(total).toBeLessThan(70);
    expect(total).toBeGreaterThan(45);
    expect(pluck.parts.filter(isNotes)).toHaveLength(12);
    for (const p of pluck.parts) expect(overlaps(p, 37, 45), `${p.name} stays out of the rap space`).toBe(false);
    expect(notesPart(4, 25).notes).toHaveLength(5);
    expect(notesPart(4, 57).notes).toHaveLength(5);
    expect(notesPart(4, 61).notes).toHaveLength(5);
  });

  it('adds three purpose-built layers: Meta Piano filigree, nylon comping and Silk Strings swells', () => {
    const [, , , , , piano, nylon, strings] = afterHours.tracks;
    const count = (track: (typeof afterHours.tracks)[number]) => track.parts.reduce((sum, p) => sum + partNoteCount(p), 0);
    expect(count(piano)).toBeGreaterThan(250);
    expect(count(nylon)).toBeGreaterThan(250);
    expect(count(strings)).toBeGreaterThan(80);
    expect(count(strings)).toBeLessThan(150);
    expect(piano.parts.every((p) => isNotes(p))).toBe(true);

    // Meta Piano: 8th-note flow in the second half of Hook 2, 16th-note filigree in the second half of the Final Hook.
    expect(notesPart(5, 29).notes.length).toBe(34);
    expect(notesPart(5, 57).notes.length).toBeGreaterThan(90);
    expect(notesPart(5, 3).length_bars).toBe(2);
    expect(notesPart(5, 33).notes.length).toBeLessThan(30);
    expect(notesPart(5, 57).notes.length / 8).toBeGreaterThanOrEqual(12);
    // Hook 1 is left to the keys, nylon and voice: the piano enters in Hook 2.
    expect(piano.parts.some((p) => overlaps(p, 5, 21))).toBe(false);

    // Meta Nylon Guitar: arpeggio in Verse 1, off-beat comping in the hooks, calls in the interlude.
    expect(notesPart(6, 13).length_bars).toBe(8);
    expect(notesPart(6, 13).notes.length).toBeGreaterThanOrEqual(30);
    expect(notesPart(6, 33).notes.every((n) => n.start < 4 || (n.start >= 8 && n.start < 12)), 'interlude: calls in bars 1 and 3, answers left to the piano').toBe(true);
    expect(notesPart(6, 5).notes.length).toBeGreaterThan(notesPart(6, 13).notes.length);
    expect(notesPart(6, 57).notes.length).toBeGreaterThan(notesPart(6, 25).notes.length);
    expect(notesPart(6, 57).notes.length).toBeGreaterThan(60);

    // Silk Strings: 3-part Pre-Hook swells, Hook 2, the last 2 Bridge bars, Final Hook + counter-line, Outro.
    expect(notesPart(7, 25).notes.length).toBe(24);
    expect(notesPart(7, 57).notes.length).toBe(24);
    const counterLine = strings.parts.filter(isNotes).filter((p) => p.start_bar === 57).flatMap((p) => p.notes).filter((n) => n.velocity === 0.45);
    expect(counterLine).toHaveLength(8);
    expect(new Set(counterLine.map((n) => parsePitch(n.pitch))).size).toBeGreaterThanOrEqual(3);
    expect(notesPart(7, 23).length_bars).toBe(2);
    expect(strings.parts.some((p) => overlaps(p, 1, 21)), 'strings sit out intro and verse').toBe(false);
    for (const p of strings.parts) expect(overlaps(p, 13, 21) || overlaps(p, 33, 45), `${p.name} stays out of verses, interlude and rap`).toBe(false);
    expect(strings.parts.filter((p) => overlaps(p, 37, 45))).toHaveLength(0);

    // No piano, nylon or strings in the Rap space; none of piano or strings in Verse 1.
    for (const t of [piano, strings]) expect(t.parts.some((p) => overlaps(p, 13, 21)), `${t.name} is out of Verse 1`).toBe(false);
    for (const t of [piano, nylon, strings]) expect(t.parts.some((p) => overlaps(p, 37, 45)), `${t.name} is out of the rap space`).toBe(false);
  });

  it('creates real arrangement contrast: a build, a bigger Hook 2, a peak Final Hook, airy verses and a sparse rap space', () => {
    const total = (from: number, to: number) => planNoteCount(from, to);
    expect(total(1, 5)).toBeLessThan(total(5, 13));
    expect(total(13, 21)).toBeLessThan(total(5, 13));
    expect(total(5, 13)).toBeLessThan(total(25, 33));
    expect(total(25, 33)).toBeLessThan(total(57, 65));
    expect(total(37, 45)).toBeLessThan(total(13, 21));
    expect(total(37, 45)).toBeLessThan(total(5, 13) * 0.6);

    const activeTracks = (fromBar: number, toBar: number) =>
      afterHours.tracks.filter((t) => t.parts.some((p) => overlaps(p, fromBar, toBar) && partNoteCount(p) > 0)).map((t) => t.name);
    expect(activeTracks(37, 45)).toEqual(['Velvet Keys', 'Finger Bass', 'Studio Kit']);
    expect(activeTracks(13, 21)).toEqual(['Velvet Keys', 'Aurora Pad', 'Finger Bass', 'Studio Kit', 'Glass Pluck', 'Meta Nylon Guitar']);
    expect(activeTracks(57, 65)).toHaveLength(8);
    expect(activeTracks(25, 33)).toHaveLength(8);
    expect(activeTracks(1, 5)).not.toContain('Glass Pluck');
    expect(activeTracks(1, 5)).toContain('Meta Piano');

    expect(partNoteCount(notesPart(0, 57))).toBeGreaterThan(partNoteCount(notesPart(0, 5)));
    expect(partNoteCount(notesPart(5, 57))).toBeGreaterThan(partNoteCount(notesPart(5, 29)));
    expect(partNoteCount(notesPart(6, 57))).toBeGreaterThan(partNoteCount(notesPart(6, 5)));
    expect(partNoteCount(notesPart(7, 23))).toBe(9);
    expect(partNoteCount(notesPart(7, 25))).toBe(24);
    expect(partNoteCount(notesPart(7, 57))).toBe(24);
  });

  it('documents every track and the special sections in short comments', () => {
    const notes = afterHours.notes!;
    expect(notes).toHaveLength(15);
    for (const n of notes) {
      expect(n.text.length, 'annotation limit is 500 characters').toBeLessThanOrEqual(500);
      if ('section' in n.on) {
        expect(n.on.section).toBeGreaterThanOrEqual(0);
        expect(n.on.section).toBeLessThan(afterHours.sections!.length);
      } else {
        expect(n.on.track).toBeGreaterThanOrEqual(0);
        expect(n.on.track).toBeLessThan(afterHours.tracks.length);
      }
    }
    const texts = notes.map((n) => n.text).join('\n');
    for (const word of ['Meta Piano', 'Meta Nylon Guitar', 'Silk Strings', 'Gm9', 'Asus4', 'Em7b5', 'Rap space']) expect(texts, word).toContain(word);
    const notedTracks = new Set(notes.flatMap((n) => ('track' in n.on ? [n.on.track] : [])));
    expect([...notedTracks].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('applies through applyPlan as one undoable step: 8 tracks, 74 regions, 2674 notes, 72 bars, no lyrics', async () => {
    await applyPlan(afterHours);
    const state = useStore.getState();
    const p = state.project;
    expect(p.name).toBe('After Hours');
    expect(p.bpm).toBe(84);
    expect(p.key).toBe('Dm');
    expect(p.tracks.map((t) => t.instrument)).toEqual(TRACKS.map((x) => x[1]));
    expect(p.tracks.map((t) => t.kind)).toEqual(TRACKS.map((x) => x[2]));
    expect(p.regions).toHaveLength(74);
    expect(p.regions.reduce((sum, r) => sum + r.notes.length, 0)).toBe(2674);
    expect(p.regions.every((r) => r.notes.length > 0)).toBe(true);
    expect(Math.max(...p.regions.map((r) => (r.start + r.length) / 4))).toBe(72);
    expect(Math.min(...p.regions.map((r) => r.start / 4))).toBe(0);
    expect(p.sections?.map((s) => s.name)).toEqual(SECTIONS.map((x) => x[0]));
    expect(p.lyrics?.lines ?? []).toHaveLength(0);
    expect(p.annotations).toHaveLength(afterHours.notes!.length);
    expect(p.annotations!.map((a) => a.text).join('\n')).toContain('Meta Piano');
    expect(p.loop).toMatchObject({ enabled: true });
    expect(p.loop.start / 4, 'loop starts on bar 1').toBeCloseTo(0);
    expect(p.loop.end / 4, 'loop covers all 72 bars').toBeCloseTo(72);
    expect(p.tracks[0].volume).toBeCloseTo(1.35);
    expect(p.tracks[1].reverb).toBeGreaterThan(p.tracks[0].reverb);
    expect(p.tracks[5].instrument).toBe('meta-piano');
    expect(p.tracks[6].instrument).toBe('meta-nylon-guitar');
    expect(p.tracks[7].instrument).toBe('silk-strings');
    expect(state.past).toHaveLength(1);
    const drumTrack = p.tracks[3];
    const drumNotes = p.regions.filter((r) => r.trackId === drumTrack.id).flatMap((r) => r.notes);
    for (const pitch of [36, 38, 42, 46, 39, 37, 45, 48, 50, 49, 51]) expect(drumNotes.some((n) => n.pitch === pitch), `drum pitch ${pitch}`).toBe(true);
    for (const i of [5, 6, 7]) {
      const tr = p.tracks[i];
      const notes = p.regions.filter((r) => r.trackId === tr.id).flatMap((r) => r.notes);
      expect(notes.length, tr.name).toBeGreaterThan(50);
    }
    state.undo();
    expect(useStore.getState().project.name).toBe('T');
    expect(useStore.getState().past).toHaveLength(0);
  });
});
