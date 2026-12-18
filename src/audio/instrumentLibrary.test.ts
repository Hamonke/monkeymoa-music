// Built-in sound library: synthesized catalogue, factory FluidR3 instruments and their bundled WAVs.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PRESETS, VOICES, findInstrument, presetById } from './instruments';
import { synthSchema } from './synthParams';
import { FLUIDR3_PRESETS, FLUIDR3_SAMPLES } from './factorySamples.generated';
import { FACTORY_PRESET_IDS, isFactoryPreset } from './factorySamples';
import { CATEGORY_HUE } from './categories';
import { categoryLabel, presetDescription, useLang } from '../i18n';
import { TEMPLATES } from '../templates';

const root = process.cwd();

afterEach(() => useLang.setState({ lang: 'en' }));

describe('the expanded instrument library', () => {
  it('ships 68 presets across the old and new categories, with unique ids', () => {
    expect(PRESETS).toHaveLength(68);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    const count = (category: string) => PRESETS.filter((p) => p.category === category).length;
    expect(count('Keys')).toBe(18);
    expect(count('Synth')).toBe(9);
    expect(count('Bass')).toBe(11);
    expect(count('Pads & Strings')).toBe(12);
    expect(count('Guitars')).toBe(4);
    expect(count('Brass & Winds')).toBe(10);
    expect(count('Drums')).toBe(4);
    expect(PRESETS.filter((p) => p.kind === 'instrument' && !p.factory)).toHaveLength(46);
    expect(PRESETS.filter((p) => p.factory)).toHaveLength(18);
    for (const p of PRESETS) expect(CATEGORY_HUE[p.category], `hue for ${p.category}`).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('gives every synthesized melodic preset a complete, in-range parameter schema', () => {
    for (const p of PRESETS.filter((x) => x.kind === 'instrument' && !x.factory)) {
      expect(VOICES[p.id], p.id).toBeTruthy();
      const schema = synthSchema(p.id);
      expect(schema, p.id).not.toBeNull();
      for (const d of schema!) {
        expect(d.default, `${p.id}.${d.id}`).toBeGreaterThanOrEqual(d.min);
        expect(d.default, `${p.id}.${d.id}`).toBeLessThanOrEqual(d.max);
      }
    }
    for (const p of PRESETS.filter((x) => x.kind === 'drums' || x.factory)) expect(synthSchema(p.id), p.id).toBeNull();
  });

  it('has English and Italian labels for every new category and preset description', () => {
    for (const p of PRESETS) expect(p.description.trim().length, p.id).toBeGreaterThan(0);
    useLang.setState({ lang: 'it' });
    expect(categoryLabel('Guitars')).toBe('Chitarre');
    expect(categoryLabel('Brass & Winds')).toBe('Ottoni e fiati');
    expect(presetDescription(presetById('fluid-grand-piano')!)).toBe('Pianoforte a coda acustico pieno e risonante');
    for (const p of PRESETS) expect(presetDescription(p), `IT description for ${p.id}`).not.toBe(p.description);
  });

  it('resolves all 18 factory sampling presets through findInstrument with zones over known samples', () => {
    expect(FLUIDR3_PRESETS).toHaveLength(18);
    expect(FACTORY_PRESET_IDS.size).toBe(18);
    const sampleIds = new Set(FLUIDR3_SAMPLES.map((s) => s.id));
    const categories = new Set(PRESETS.filter((p) => p.factory).map((p) => p.category));
    expect(categories).toEqual(new Set(['Keys', 'Guitars', 'Bass', 'Pads & Strings', 'Brass & Winds']));

    for (const p of FLUIDR3_PRESETS) {
      expect(p.kind).toBe('instrument');
      expect(isFactoryPreset(p.id)).toBe(true);
      const found = findInstrument(p.id);
      expect(found?.factory, p.id).toBe(p.factory);
      expect(found?.category).toBe(p.category);
      const f = p.factory!;
      expect(f.id).toBe(p.id);
      expect(f.source).toBe('soundfont');
      expect(f.zones.length).toBeGreaterThan(0);
      expect(f.attack).toBeGreaterThanOrEqual(0.001);
      expect(f.release).toBeGreaterThanOrEqual(0.03);
      for (const z of f.zones) {
        expect(sampleIds.has(z.sampleId), `${p.id}: ${z.sampleId}`).toBe(true);
        expect(z.root).toBeGreaterThanOrEqual(0);
        expect(z.root).toBeLessThanOrEqual(127);
        expect(z.lo).toBeLessThanOrEqual(z.hi);
        expect(Number.isFinite(z.gain)).toBe(true);
        if (z.loopStart !== undefined) {
          expect(z.loopStart).toBeGreaterThanOrEqual(0);
          expect(z.loopEnd!).toBeGreaterThan(z.loopStart);
        }
      }
    }
    expect(presetById('fluid-grand-piano')!.factory!.zones.some((z) => z.loopEnd !== undefined)).toBe(true);
    // The old synthesized presets are untouched.
    expect(presetById('felt-piano')?.factory).toBeUndefined();
    expect(presetById('felt-piano')?.name).toBe('Felt Piano');
  });

  it('has every manifest WAV on disk, valid mono PCM16, hashed to its sample id, with loops inside the audio', () => {
    const dir = path.join(root, 'public', 'instruments', 'fluidr3');
    const wavs = fs.readdirSync(dir).filter((f) => f.endsWith('.wav'));
    expect(wavs).toHaveLength(FLUIDR3_SAMPLES.length);
    expect(FLUIDR3_SAMPLES).toHaveLength(209);
    const ids = new Set<string>();
    const durations = new Map<string, number>();
    let total = 0;
    for (const s of FLUIDR3_SAMPLES) {
      expect(ids.has(s.id), s.id).toBe(false);
      ids.add(s.id);
      const file = path.join(root, 'public', s.file);
      expect(fs.existsSync(file), s.file).toBe(true);
      const buf = fs.readFileSync(file);
      expect(buf.byteLength, s.file).toBe(s.bytes);
      expect(buf.toString('ascii', 0, 4), s.file).toBe('RIFF');
      expect(buf.toString('ascii', 8, 12), s.file).toBe('WAVE');
      expect(buf.readUInt16LE(20), s.file).toBe(1); // PCM
      expect(buf.readUInt16LE(22), s.file).toBe(1); // mono
      const rate = buf.readUInt32LE(24);
      expect(rate, s.file).toBeGreaterThanOrEqual(8000);
      expect(buf.readUInt16LE(34), s.file).toBe(16); // bits
      const dataBytes = buf.readUInt32LE(40);
      expect(44 + dataBytes, s.file).toBe(buf.byteLength);
      expect(buf.readUInt32LE(4), s.file).toBe(36 + dataBytes);
      expect('smp_' + crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16), s.file).toBe(s.id);
      durations.set(s.id, dataBytes / 2 / rate);
      total += buf.byteLength;
      expect(buf.byteLength, s.file).toBeLessThan(25 * 1024 * 1024);
    }
    expect(wavs.sort()).toEqual([...ids].map((id) => `${id}.wav`).sort());
    expect(total).toBeLessThan(27 * 1024 * 1024); // 209 files ≈ 25.1 MiB
    // Loop points are seconds: every loop must end inside its own sample.
    for (const p of FLUIDR3_PRESETS)
      for (const z of p.factory!.zones) {
        if (z.loopEnd === undefined) continue;
        expect(z.loopEnd, `${p.id} loop`).toBeLessThanOrEqual(durations.get(z.sampleId)! + 1e-6);
      }
  });

  it('uses the richer presets in templates instead of the 8-bit chip for guitars, and every template preset exists', () => {
    for (const t of TEMPLATES) for (const tr of t.plan.tracks) expect(presetById(tr.instrument), `${t.id}: ${tr.instrument}`).toBeTruthy();
    const guitar = (id: string) => TEMPLATES.find((t) => t.id === id)!.plan.tracks.find((tr) => tr.name === 'Guitar')!.instrument;
    expect(guitar('rock')).toBe('clean-electric');
    expect(guitar('bossa')).toBe('fluid-nylon-guitar');
    expect(guitar('songwriter')).toBe('fluid-steel-guitar');
    for (const t of TEMPLATES) expect(t.plan.tracks.some((tr) => tr.instrument === 'chip'), t.id).toBe(false);
  });
});
