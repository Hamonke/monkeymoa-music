// After Hours: the built-in 84 BPM D minor starter. Shape, harmony, drum patterns and a real applyPlan run.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseChord, parsePitch } from '../music';
import type { PartSpec } from '../generate/plan';
import { useStore } from '../store';
import { commands } from '../commands';
import { applyPlan } from '../generate/apply';
import { t, useLang } from '../i18n';
import { TEMPLATES } from './index';
import { AFTER_HOURS_BARS, AFTER_HOURS_BASS_ROOTS, AFTER_HOURS_CHORDS, AFTER_HOURS_DRUMS, afterHours } from './afterHours';

const isNotes = (p: PartSpec): p is Extract<PartSpec, { type: 'notes' }> => p.type === 'notes';
const isDrums = (p: PartSpec): p is Extract<PartSpec, { type: 'drums' }> => p.type === 'drums';
const chordTones = (symbol: string) => new Set(parseChord(symbol, 4).map((n) => n % 12));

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

  it('has English and Italian labels for the gallery card and the Welcome shortcut', () => {
    expect(t('tpl.afterhours')).toBe('After Hours');
    expect(t('tpl.afterhours.sub')).toContain('R&B');
    expect(t('wel.afterhours')).toContain('After Hours');
    useLang.setState({ lang: 'it' });
    expect(t('tpl.afterhours')).toBe('After Hours');
    expect(t('tpl.afterhours.sub')).toContain('R&B');
    expect(t('wel.afterhours')).toContain('After Hours');
  });

  it('has the five-track sample recipe and a 72-bar arrangement that adds up', () => {
    expect(afterHours.tracks.map((t) => [t.name, t.instrument, t.kind ?? 'instrument'])).toEqual([
      ['Velvet Keys', 'velvet-keys', 'instrument'],
      ['Aurora Pad', 'aurora-pad', 'instrument'],
      ['Finger Bass', 'finger-bass', 'instrument'],
      ['Studio Kit', 'kit-studio', 'drums'],
      ['Glass Pluck', 'pluck', 'instrument'],
    ]);
    const [keys, pad, bass, drums, pluck] = afterHours.tracks;
    expect(keys.volume).toBeCloseTo(0.62);
    expect(keys.reverb).toBeCloseTo(0.35);
    expect(pad.volume).toBeCloseTo(0.5);
    expect(pad.reverb!).toBeGreaterThan(keys.reverb!);
    expect(bass.volume).toBeCloseTo(0.72);
    expect(drums.volume!).toBeGreaterThan(0);
    expect(pluck.volume!).toBeLessThanOrEqual(0.55);

    const sections = afterHours.sections!;
    expect(sections.map((s) => [s.name, s.kind, s.start_bar, s.length_bars])).toEqual([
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
    ]);
    let at = 1;
    for (const s of sections) {
      expect(s.start_bar, s.name).toBe(at);
      at += s.length_bars;
    }
    expect(at - 1).toBe(AFTER_HOURS_BARS);
    expect(afterHours.loop).toEqual([1, AFTER_HOURS_BARS + 1]);
  });

  it('writes no lyrics and no vocal melody — the top line is left for the user', () => {
    expect(afterHours.lyrics).toBeUndefined();
    for (const t of afterHours.tracks) expect(t.name.toLowerCase()).not.toContain('vocal');
    expect(afterHours.notes?.some((n) => /no lyrics|your words|your voice/i.test(n.text))).toBe(true);
  });

  it('keeps every chord in D minor’s four-bar loop and every chord symbol parseable', () => {
    expect([...AFTER_HOURS_CHORDS]).toEqual(['Dm9', 'Bbmaj7', 'Fmaj7', 'Cadd9']);
    for (const symbol of AFTER_HOURS_CHORDS) expect(() => parseChord(symbol, 3)).not.toThrow();
    const chordParts = afterHours.tracks.flatMap((t) => t.parts).filter((p): p is Extract<PartSpec, { type: 'chords' }> => p.type === 'chords');
    expect(chordParts.length).toBeGreaterThan(0);
    for (const part of chordParts) {
      expect(part.beats_per_chord).toBe(4);
      part.chords.forEach((chord, i) => expect(chord, `${part.name} bar ${i + 1}`).toBe(AFTER_HOURS_CHORDS[(part.start_bar - 1 + i) % 4]));
    }
    // The pad sits out the rap space entirely.
    const padParts = afterHours.tracks[1].parts.filter((p): p is Extract<PartSpec, { type: 'chords' }> => p.type === 'chords');
    for (const part of padParts) {
      const endBar = part.start_bar + part.chords.length / 4 - 1;
      expect(endBar < 37 || part.start_bar > 44, `${part.name} stays out of the rap space`).toBe(true);
    }
    expect(padParts.some((p) => p.start_bar === 1)).toBe(true);
  });

  it('plays the bass roots D2 → Bb1 → F1 → C2 in the hook, with a late pickup', () => {
    expect([...AFTER_HOURS_BASS_ROOTS]).toEqual(['D2', 'Bb1', 'F1', 'C2']);
    const bass = afterHours.tracks[2];
    const hook = bass.parts.find((p): p is Extract<PartSpec, { type: 'notes' }> => p.type === 'notes' && p.start_bar === 5)!;
    expect(hook.length_bars).toBe(8);
    const roots = hook.notes.filter((n) => n.start % 4 === 0).map((n) => parsePitch(n.pitch));
    expect(roots).toEqual([0, 1, 2, 3, 0, 1, 2, 3].map((i) => parsePitch(AFTER_HOURS_BASS_ROOTS[i])));
    const first = hook.notes.filter((n) => n.start < 4);
    expect(first).toHaveLength(2);
    expect(first[0]).toMatchObject({ start: 0, duration: 3.35 });
    expect(first[1]).toMatchObject({ start: 3.5, duration: 0.45 });
    // Rap space is sparser: one sustained root per bar, no pickups.
    const rap = bass.parts.find((p): p is Extract<PartSpec, { type: 'notes' }> => p.type === 'notes' && p.start_bar === 37)!;
    expect(rap.notes).toHaveLength(8);
    expect(rap.notes.every((n) => n.duration! >= 3.5)).toBe(true);
  });

  it('has a two-bar half-time Studio Kit groove and other patterns that fill their bars exactly', () => {
    expect(afterHours.tracks[3].parts.length).toBe(8);
    for (const part of afterHours.tracks[3].parts) {
      if (!isDrums(part)) continue;
      expect(part.bars * 16, part.name).toBeGreaterThan(0);
      for (const [piece, steps] of Object.entries(part.pattern)) {
        expect(steps.length, `${part.name} ${piece}`).toBe(part.bars * 16);
        expect(steps, `${part.name} ${piece}`).toMatch(/^[xXo.\-]+$/);
      }
    }
    const hook = AFTER_HOURS_DRUMS.hook;
    expect(hook.bars).toBe(8);
    for (const piece of ['kick', 'snare', 'hihat', 'openhat', 'crash'] as const) expect(hook.pattern[piece]).toBeDefined();
    const bars = (s: string, n: number) => Array.from({ length: n }, (_, i) => s.slice(i * 16, i * 16 + 16));
    const kicks = bars(hook.pattern.kick, hook.bars);
    expect(new Set(kicks).size).toBeGreaterThan(1); // not the same bar eight times
    // Half-time: the snare (and ghost) lives at beat 3, never on beat 1 or 2.
    for (const bar of bars(hook.pattern.snare, hook.bars)) expect(bar.slice(0, 8)).toBe('........');
    expect(bars(hook.pattern.snare, hook.bars)[0][8]).toBe('x');
    // The accent/ghost vocabulary really is used: the second bar has a ghost snare and a late kick.
    expect(kicks[1][14]).toBe('x');
    expect(bars(hook.pattern.snare, hook.bars)[1][15]).toBe('o');
    // The rap section uses rim and off-beat hats, the bridge builds, the final hook adds clap + crash.
    expect(AFTER_HOURS_DRUMS.rap.pattern.rim).toBeDefined();
    expect(AFTER_HOURS_DRUMS.rap.pattern.hihat.startsWith('..x')).toBe(true);
    expect(AFTER_HOURS_DRUMS.bridge.pattern.snare.slice(0, 16)).toBe('................');
    expect(AFTER_HOURS_DRUMS.finalHook.pattern.clap).toBeDefined();
    expect(AFTER_HOURS_DRUMS.finalHook.pattern.crash.slice(0, 16)).toBe('X...............');
  });

  it('answers with 3–5 gentle Glass Pluck notes that are all chord tones, in the last two bars', () => {
    const pluck = afterHours.tracks[4];
    expect(pluck.instrument).toBe('pluck');
    let total = 0;
    for (const part of pluck.parts) {
      if (!isNotes(part)) continue;
      expect(part.length_bars).toBe(4);
      expect(part.notes.length, part.name).toBeGreaterThanOrEqual(3);
      expect(part.notes.length, part.name).toBeLessThanOrEqual(5);
      total += part.notes.length;
      for (const n of part.notes) {
        expect(n.velocity!, `${part.name} velocity`).toBeLessThanOrEqual(0.55);
        expect(n.velocity!).toBeGreaterThanOrEqual(0.3);
        expect(n.start, `${part.name} leaves bars 1–2 open`).toBeGreaterThanOrEqual(8);
        expect(n.start + (n.duration ?? 1)).toBeLessThanOrEqual(16);
        const localBar = Math.floor(n.start / 4);
        const chord = AFTER_HOURS_CHORDS[localBar % 4];
        expect(chordTones(chord).has(parsePitch(n.pitch) % 12), `${part.name} ${n.pitch} over ${chord}`).toBe(true);
      }
      expect(new Set(part.notes.map((n) => n.pitch)).size).toBeGreaterThanOrEqual(3);
    }
    expect(total).toBeLessThan(60); // sparse: far fewer notes than a lead line
    // No pluck at all in the rap space — that 8 bars is left empty on purpose.
    expect(pluck.parts.some((p) => p.start_bar >= 37 && p.start_bar <= 44)).toBe(false);
  });

  it('applies through applyPlan as one undoable step: 5 tracks, 51 regions, 72 bars, no lyrics', async () => {
    await applyPlan(afterHours);
    const state = useStore.getState();
    const p = state.project;
    expect(p.name).toBe('After Hours');
    expect(p.bpm).toBe(84);
    expect(p.key).toBe('Dm');
    expect(p.tracks.map((t) => t.instrument)).toEqual(['velvet-keys', 'aurora-pad', 'finger-bass', 'kit-studio', 'pluck']);
    expect(p.tracks.map((t) => t.kind)).toEqual(['instrument', 'instrument', 'instrument', 'drums', 'instrument']);
    expect(p.regions).toHaveLength(51);
    expect(p.regions.every((r) => r.notes.length > 0)).toBe(true);
    expect(Math.max(...p.regions.map((r) => (r.start + r.length) / 4))).toBe(72);
    expect(Math.min(...p.regions.map((r) => r.start / 4))).toBe(0);
    expect(p.sections?.map((s) => s.name)).toEqual(['Intro', 'Hook', 'Verse', 'Pre-Hook', 'Hook 2', 'Interlude', 'Verse 2 — Rap space', 'Pre-Hook 2', 'Bridge', 'Final Hook', 'Outro']);
    expect(p.lyrics?.lines ?? []).toHaveLength(0);
    expect(p.annotations).toHaveLength(afterHours.notes!.length);
    expect(p.loop).toMatchObject({ enabled: true });
    expect((p.loop.start / 4), 'loop starts on bar 1').toBeCloseTo(0);
    expect((p.loop.end / 4), 'loop covers all 72 bars').toBeCloseTo(72);
    expect(p.tracks[0].volume).toBeCloseTo(0.62);
    expect(p.tracks[1].reverb).toBeGreaterThan(p.tracks[0].reverb);
    expect(state.past).toHaveLength(1);
    // The drum track really received kick/snare/hat notes (not just region shells).
    const drumTrack = p.tracks[3];
    const drumNotes = p.regions.filter((r) => r.trackId === drumTrack.id).flatMap((r) => r.notes);
    expect(drumNotes.some((n) => n.pitch === 36)).toBe(true);
    expect(drumNotes.some((n) => n.pitch === 38)).toBe(true);
    expect(drumNotes.some((n) => n.pitch === 42)).toBe(true);
    expect(drumNotes.some((n) => n.pitch === 46)).toBe(true);
    expect(drumNotes.some((n) => n.pitch === 39), 'final hook clap').toBe(true);
    // One undo restores the empty scratch project.
    state.undo();
    expect(useStore.getState().project.name).toBe('T');
  });
});
