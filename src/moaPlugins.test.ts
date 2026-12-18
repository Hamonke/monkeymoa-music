import { describe, expect, it } from 'vitest';
import {
  MOA_PLUGINS,
  MOA_PLUGIN_IDS,
  MOA_TUNE_SCALES,
  clampMoaParam,
  defaultMoaParams,
  moaPlugin,
  normalizeMoaSlot,
  normalizeMoaSlots,
  newMoaSlot,
} from './moaPlugins';
import { migrate } from './migrations';
import { normalizeFx } from './audio/fx';
import { MOA_DSP_IDS } from './audio/worklets/moa-dsp.js';
import { makeTrack, useStore } from './store';

describe('MonkeyMoa plugin catalog', () => {
  it('ships a rich, original suite including an Auto-Tune style pitch plugin', () => {
    expect(MOA_PLUGINS.length).toBeGreaterThanOrEqual(8);
    expect(MOA_PLUGIN_IDS).toContain('tuneup');
    expect(new Set(MOA_PLUGIN_IDS).size).toBe(MOA_PLUGIN_IDS.length);
    for (const p of MOA_PLUGINS) {
      expect(p.name.length).toBeGreaterThan(2);
      expect(p.description.length).toBeGreaterThan(40);
      expect(p.inspiredBy.length).toBeGreaterThan(0);
      expect(p.params.length).toBeGreaterThanOrEqual(3);
      expect(new Set(p.params.map((q) => q.id)).size).toBe(p.params.length);
      for (const q of p.params) {
        expect(q.min).toBeLessThanOrEqual(q.max);
        expect(q.default).toBeGreaterThanOrEqual(q.min);
        expect(q.default).toBeLessThanOrEqual(q.max);
        if (q.options) {
          expect(q.options.length).toBeGreaterThan(1);
          expect(q.options.some((o) => o.value === q.default)).toBe(true);
          expect(q.min).toBeLessThanOrEqual(Math.min(...q.options.map((o) => o.value)));
          expect(q.max).toBeGreaterThanOrEqual(Math.max(...q.options.map((o) => o.value)));
        }
      }
    }
    expect(MOA_TUNE_SCALES.length).toBe(8);
    expect(MOA_TUNE_SCALES[1]).toEqual([0, 2, 4, 5, 7, 9, 11]); // C major
  });

  it('has a DSP class for every catalog id (and no strays)', () => {
    expect([...MOA_DSP_IDS].sort()).toEqual([...MOA_PLUGIN_IDS].sort());
  });

  it('gives every plugin a fresh copy of its defaults', () => {
    const a = defaultMoaParams('cloud');
    const b = defaultMoaParams('cloud');
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    a.mix = 99;
    expect(defaultMoaParams('cloud').mix).toBe(0.3);
    expect(defaultMoaParams('nope')).toEqual({});
    expect(moaPlugin('nope')).toBeUndefined();
  });

  it('creates new enabled slots with only numeric, in-range defaults', () => {
    const s = newMoaSlot('tuneup');
    expect(s.id).toMatch(/^moa_/);
    expect(s.pluginId).toBe('tuneup');
    expect(s.on).toBe(true);
    expect(s.params).toMatchObject({ key: 0, scale: 1, amount: 0.85, speed: 30, mix: 1 });
    expect(Object.values(s.params).every((v) => typeof v === 'number' && Number.isFinite(v))).toBe(true);
    expect(newMoaSlot('tuneup').id).not.toBe(s.id);
    expect(() => newMoaSlot('nope')).toThrow(/Unknown MonkeyMoa plugin/);
  });
});

describe('MonkeyMoa slot normalization (old projects, bad values)', () => {
  it('fills missing parameters with defaults and drops unknown parameters', () => {
    const s = normalizeMoaSlot({ id: 'a', pluginId: 'tuneup', params: { amount: 0.4, bogus: 1 } })!;
    expect(s.on).toBe(true);
    expect(s.params).toEqual({ key: 0, scale: 1, amount: 0.4, speed: 30, mix: 1 });
  });

  it('clamps sliders, snaps selects and survives garbage', () => {
    const s = normalizeMoaSlot({ id: 'a', pluginId: 'tuneup', on: false, params: { amount: 7, speed: 1, key: 99.2, scale: 42, mix: NaN } })!;
    expect(s.on).toBe(false);
    expect(s.params.amount).toBe(1);
    expect(s.params.speed).toBe(5);
    expect(s.params.key).toBe(11);
    expect(s.params.scale).toBe(7);
    expect(s.params.mix).toBe(1); // NaN → default
    const e = normalizeMoaSlot({ id: 'b', pluginId: 'echo', params: { time: 0.55 } })!;
    expect(e.params.time).toBe(0.5); // nearest listed note value
    expect(normalizeMoaSlot(null)).toBeNull();
    expect(normalizeMoaSlot({ pluginId: '' })).toBeNull();
    expect(normalizeMoaSlot({ id: 'x', pluginId: 'future-fx', params: { foo: 2, bar: 'x' } })).toEqual({ id: 'x', pluginId: 'future-fx', on: true, params: { foo: 2 } });
  });

  it('normalizes whole lists: unique, deterministic ids and stable output', () => {
    expect(normalizeMoaSlots(undefined)).toEqual([]);
    expect(normalizeMoaSlots({})).toEqual([]);
    const once = normalizeMoaSlots([
      { id: 'dup', pluginId: 'cloud', on: true, params: {} },
      { id: 'dup', pluginId: 'echo', on: false, params: { feedback: 2 } },
      { pluginId: 'bass' },
      null,
    ]);
    expect(once.map((s) => s.id)).toEqual(['dup', 'moa_2', 'moa_3']);
    expect(once[0].params).toEqual(defaultMoaParams('cloud'));
    expect(once[1].on).toBe(false);
    expect(once[1].params.feedback).toBe(0.9);
    expect(normalizeMoaSlots(once)).toEqual(once);
  });

  it('clampMoaParam is safe for non-finite values', () => {
    const p = moaPlugin('cloud')!.params.find((x) => x.id === 'decay')!;
    expect(clampMoaParam(p, Infinity)).toBe(p.default);
    expect(clampMoaParam(p, 999)).toBe(12);
    expect(clampMoaParam(p, 0)).toBe(0.3);
  });
});

describe('TrackFx / project normalization', () => {
  it('normalizeFx adds an empty moa list to old tracks and keeps existing WAM slots', () => {
    const old = normalizeFx(undefined);
    expect(old.moa).toEqual([]);
    expect(old.plugins).toEqual([]);
    const slot = { id: 'w1', url: 'https://example.test/effect.js', name: 'WAM', on: true };
    const fx = normalizeFx({ plugins: [slot], moa: [{ id: 'm1', pluginId: 'thickener', on: true, params: { amount: 3 } }] });
    expect(fx.plugins).toEqual([slot]);
    expect(fx.moa).toEqual([{ id: 'm1', pluginId: 'thickener', on: true, params: { ...defaultMoaParams('thickener'), amount: 1 } }]);
    // normalizeFx is pure: the input slot list is untouched.
    expect(slot.on).toBe(true);
  });

  it('migrate() normalizes MonkeyMoa slots in existing projects and leaves old ones without the field untouched', () => {
    const raw = {
      version: 3,
      tracks: [
        {
          id: 't1',
          name: 'Vox',
          kind: 'instrument',
          instrument: 'keys',
          color: '#fff',
          volume: 0.8,
          pan: 0,
          mute: false,
          solo: false,
          reverb: 0,
          delay: 0,
          cutoff: 1,
          fx: { amp: { on: false }, eq: { on: false }, comp: { on: false }, moa: [{ id: 'a', pluginId: 'tuneup', on: true, params: { amount: 2, nope: 1 } }] },
        },
        { id: 't2', name: 'Drums', kind: 'audio', instrument: 'none', color: '#000', volume: 0.8, pan: 0, mute: false, solo: false, reverb: 0, delay: 0, cutoff: 1 },
      ],
      regions: [],
    };
    const p = migrate(raw, 1);
    expect(p.tracks[0].fx!.moa).toHaveLength(1);
    expect(p.tracks[0].fx!.moa![0].params).toEqual({ ...defaultMoaParams('tuneup'), amount: 1 });
    expect(Object.keys(p.tracks[0].fx!.moa![0].params)).not.toContain('nope');
    expect(p.tracks[1].fx).toBeUndefined();
    expect(normalizeFx(p.tracks[1].fx).moa).toEqual([]);
    // migrate never mutates its input
    expect((raw.tracks[0].fx!.moa[0].params as { amount: number }).amount).toBe(2);
  });

  it('MonkeyMoa slots are plain project JSON and come back through undo/redo snapshots', () => {
    const st = () => useStore.getState();
    const track = makeTrack(st().project, 'instrument');
    st().commit((d) => void d.tracks.push(track), { history: false });
    const slot = newMoaSlot('tuneup');
    st().commit((d) => {
      const t = d.tracks.find((x) => x.id === track.id)!;
      t.fx = normalizeFx(t.fx);
      t.fx.moa = [{ ...slot, params: { ...slot.params, amount: 0.42 } }];
    });
    expect(st().project.tracks.find((x) => x.id === track.id)!.fx!.moa![0].params.amount).toBe(0.42);
    // It survives the round trip through JSON (the project file / autosave).
    const json = JSON.parse(JSON.stringify(st().project));
    expect(json.tracks.find((x: { id: string }) => x.id === track.id).fx.moa[0].pluginId).toBe('tuneup');
    expect(json.tracks.find((x: { id: string }) => x.id === track.id).fx.moa[0].params.amount).toBe(0.42);
    st().undo();
    expect(st().project.tracks.find((x) => x.id === track.id)!.fx?.moa ?? []).toEqual([]);
    st().redo();
    expect(st().project.tracks.find((x) => x.id === track.id)!.fx!.moa![0].params.amount).toBe(0.42);
    // Removing it is also undoable.
    st().commit((d) => {
      const t = d.tracks.find((x) => x.id === track.id)!;
      t.fx!.moa = [];
    });
    expect(st().project.tracks.find((x) => x.id === track.id)!.fx!.moa).toEqual([]);
    st().undo();
    expect(st().project.tracks.find((x) => x.id === track.id)!.fx!.moa).toHaveLength(1);
  });
});
