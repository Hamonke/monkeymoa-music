import { describe, expect, it } from 'vitest';
import { defaultMoaParams, MOA_PLUGIN_IDS } from '../moaPlugins';
import {
  AutoPan,
  BassBloom,
  CloudReverb,
  MOA_DSP_IDS,
  MoaLimiter,
  MultibandGlue,
  StutterGate,
  TempoEcho,
  Thickener,
  TuneUp,
  WideChorus,
  createMoaDsp,
  type MoaDsp,
} from './worklets/moa-dsp.js';

const FS = 48000;
const BLOCK = 128;

function sine(freq: number, seconds: number, amp = 0.3, fs = FS): Float32Array {
  const n = Math.round(seconds * fs);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / fs);
  return out;
}

function run(
  dsp: MoaDsp,
  input: Float32Array[],
  seconds: number,
  opts: { fs?: number; now0?: number; block?: number } = {},
): Float32Array[] {
  const fs = opts.fs ?? FS;
  const n = Math.round(seconds * fs);
  const block = opts.block ?? BLOCK;
  const out = [new Float32Array(n), new Float32Array(n)];
  for (let off = 0; off < n; off += block) {
    const len = Math.min(block, n - off);
    const inB = [0, 1].map((c) => {
      const b = new Float32Array(len);
      const src = input[Math.min(c, input.length - 1)];
      if (src) b.set(src.subarray(off, Math.min(src.length, off + len)));
      return b;
    });
    const outB = [new Float32Array(len), new Float32Array(len)];
    dsp.process(inB, outB, (opts.now0 ?? 0) + off / fs);
    for (let c = 0; c < 2; c++) out[c].set(outB[c], off);
  }
  return out;
}

function rms(a: Float32Array, from = 0, to = a.length): number {
  from = Math.max(0, Math.floor(from));
  to = Math.min(a.length, Math.floor(to));
  let s = 0;
  for (let i = from; i < to; i++) s += a[i] * a[i];
  return Math.sqrt(s / Math.max(1, to - from));
}
function peak(a: Float32Array, from = 0, to = a.length): number {
  from = Math.max(0, Math.floor(from));
  to = Math.min(a.length, Math.floor(to));
  let m = 0;
  for (let i = from; i < to; i++) m = Math.max(m, Math.abs(a[i]));
  return m;
}
function finite(...chs: Float32Array[]): boolean {
  for (const c of chs) for (let i = 0; i < c.length; i++) if (!Number.isFinite(c[i])) return false;
  return true;
}
/** Average frequency from upward zero crossings (with linear interpolation), in a steady window. */
function zeroCrossFreq(x: Float32Array, fs: number, from: number, length: number): number {
  const end = Math.min(x.length - 1, from + length);
  const times: number[] = [];
  for (let i = Math.max(1, from); i < end; i++) {
    if (x[i - 1] < 0 && x[i] >= 0) times.push(i - 1 + -x[i - 1] / (x[i] - x[i - 1]));
  }
  if (times.length < 4) return 0;
  return ((times.length - 1) * fs) / (times[times.length - 1] - times[0]);
}
function cents(f: number, ref: number): number {
  return 1200 * Math.log2(f / ref);
}
/** Deterministic noise + a tone, for generic smoke tests. */
function mixSignal(seconds: number, amp = 0.2, fs = FS): Float32Array[] {
  const n = Math.round(seconds * fs);
  let seed = 1234567;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    l[i] = amp * (0.5 * Math.sin((2 * Math.PI * 220 * i) / fs) + 0.5 * rnd());
    r[i] = amp * (0.5 * Math.sin((2 * Math.PI * 330 * i) / fs) + 0.5 * rnd());
  }
  return [l, r];
}

describe('MonkeyMoa DSP — Tune Up (real monophonic pitch correction)', () => {
  it('pulls a 40-cent-flat A4 (450.4 Hz) to A4 = 440 Hz in C major', () => {
    const dsp = new TuneUp(FS);
    dsp.set({ key: 0, scale: 1, amount: 1, speed: 15, mix: 1 });
    const src = sine(450.4, 2.2, 0.35);
    const [out] = run(dsp, [src, src], 2.2);
    expect(finite(out)).toBe(true);
    expect(dsp.voiced).toBe(true);
    expect(rms(out, FS, FS * 2)).toBeGreaterThan(0.15);
    const f = zeroCrossFreq(out, FS, FS, FS);
    expect(Math.abs(cents(f, 440))).toBeLessThan(8);
    // The input was off by ~40 cents; the correction is real, not a relabel.
    expect(Math.abs(cents(450.4, 440))).toBeGreaterThan(30);
  });

  it('snaps to the scale (480 Hz → B4 493.88 in C major) rather than to a fixed frequency', () => {
    const dsp = new TuneUp(FS);
    dsp.set({ key: 0, scale: 1, amount: 1, speed: 12, mix: 1 });
    const src = sine(480, 2.0, 0.35);
    const [out] = run(dsp, [src, src], 2.0);
    const f = zeroCrossFreq(out, FS, FS * 0.9, FS * 0.8);
    expect(Math.abs(cents(f, 493.88))).toBeLessThan(10);
  });

  it('changes the target with the chosen key/scale: C#4 stays in D major but snaps to D4 in C major', () => {
    // 277.18 Hz (C#4) is the third of D major, so D major leaves it alone. In C major it is out of key
    // and sits between C4 and D4; the slightly sharp detected pitch takes it up to D4 = 293.66 Hz.
    const src = sine(277.18, 2.0, 0.35);
    const cMajor = new TuneUp(FS);
    cMajor.set({ key: 0, scale: 1, amount: 1, speed: 15, mix: 1 });
    const [a] = run(cMajor, [src, src], 2.0);
    const fa = zeroCrossFreq(a, FS, FS * 0.9, FS * 0.8);
    expect(Math.abs(cents(fa, 293.66))).toBeLessThan(10);
    const dMajor = new TuneUp(FS);
    dMajor.set({ key: 2, scale: 1, amount: 1, speed: 15, mix: 1 });
    const [b] = run(dMajor, [src, src], 2.0);
    const fb = zeroCrossFreq(b, FS, FS * 0.9, FS * 0.8);
    expect(Math.abs(cents(fb, 277.18))).toBeLessThan(8); // in key: left alone (dry)
  });

  it('leaves an in-tune note alone and amount=0 is a pure passthrough', () => {
    const inTune = sine(440, 1.4, 0.3);
    const dsp = new TuneUp(FS);
    dsp.set({ key: 0, scale: 1, amount: 1, speed: 10, mix: 1 });
    const [out] = run(dsp, [inTune, inTune], 1.4);
    let diff = 0;
    for (let i = FS; i < inTune.length; i++) diff = Math.max(diff, Math.abs(out[i] - inTune[i]));
    expect(diff).toBeLessThan(0.01); // in tune → the shifter crossfades out (dry)
    const zero = new TuneUp(FS);
    zero.set({ amount: 0, mix: 1 });
    const src = sine(450.4, 0.8, 0.3);
    const [o0] = run(zero, [src, src], 0.8);
    for (let i = 0; i < src.length; i += 97) expect(o0[i]).toBeCloseTo(src[i], 6);
  });

  it('honours Mix: 0 is exactly dry, and 0.5 is a blend', () => {
    const src = sine(450.4, 1.6, 0.3);
    const dry = new TuneUp(FS);
    dry.set({ key: 0, scale: 1, amount: 1, slow: 1, mix: 0, speed: 15 });
    const [o0] = run(dry, [src, src], 1.6);
    const half = new TuneUp(FS);
    half.set({ key: 0, scale: 1, amount: 1, mix: 0.5, speed: 15 });
    const [oh] = run(half, [src, src], 1.6);
    for (let i = 0; i < src.length; i += 101) expect(o0[i]).toBeCloseTo(src[i], 6);
    expect(rms(oh, FS, FS * 1.6)).toBeGreaterThan(0.05);
    expect(finite(...[oh])).toBe(true);
  });
});

describe('MonkeyMoa DSP — Multiband Glue (OTT style)', () => {
  it('lifts quiet detail with upward compression', () => {
    const dsp = new MultibandGlue(FS);
    dsp.set({ depth: 1, upward: 1, release: 90, tone: 0, output: 0, mix: 1 });
    const src = sine(1000, 1.5, 0.02);
    const [out] = run(dsp, [src, src], 1.5);
    expect(rms(out, FS, FS * 1.5)).toBeGreaterThan(rms(src, FS, FS * 1.5) * 1.25);
    expect(finite(out)).toBe(true);
  });

  it('tames loud peaks with downward compression', () => {
    const dsp = new MultibandGlue(FS);
    dsp.set({ depth: 1, upward: 0, release: 90, tone: 0, output: 0, mix: 1 });
    const src = sine(1000, 1.2, 0.8);
    const [out] = run(dsp, [src, src], 1.2);
    expect(rms(out, FS * 0.5, FS * 1.2)).toBeLessThan(rms(src, FS * 0.5, FS * 1.2) * 0.7);
    expect(peak(out)).toBeLessThan(0.9);
  });

  it('is close to unity with Depth 0, and dry with Mix 0', () => {
    const src = sine(440, 0.8, 0.4);
    const flat = new MultibandGlue(FS);
    flat.set({ depth: 0, mix: 1 });
    const [f] = run(flat, [src, src], 0.8);
    expect(Math.abs(rms(f, FS * 0.2) / rms(src, FS * 0.2) - 1)).toBeLessThan(0.03);
    const dry = new MultibandGlue(FS);
    dry.set({ depth: 1, mix: 0 });
    const [d] = run(dry, [src, src], 0.8);
    for (let i = 0; i < src.length; i += 67) expect(d[i]).toBeCloseTo(src[i], 6);
  });

  it('is deterministic and handles stereo independently', () => {
    const inp = mixSignal(0.6, 0.3);
    const a = new MultibandGlue(FS);
    a.set({ depth: 0.7 });
    const b = new MultibandGlue(FS);
    b.set({ depth: 0.7 });
    const [al, ar] = run(a, inp, 0.6);
    const [bl, br] = run(b, inp, 0.6);
    expect(al).toEqual(bl);
    expect(ar).toEqual(br);
    expect(al).not.toEqual(ar);
  });
});

describe('MonkeyMoa DSP — Stutter Gate (tempo-locked, deterministic)', () => {
  const CLOCK = { time: 0, beat: 0, bpm: 120 };
  it('gates on the beat grid: trance-gate step 1 is silent, step 2 is open', () => {
    const dsp = new StutterGate(FS);
    dsp.setClock(CLOCK);
    dsp.set({ pattern: 0, rate: 0.25, depth: 1, mix: 1 });
    const src = sine(220, 1.2, 0.5);
    const [out] = run(dsp, [src, src], 1.2, { now0: 0 });
    // 120 bpm → a 1/16 step is 0.125 s. Pattern 0: [open, closed, open, open, ...]
    expect(rms(out, FS * 0.15, FS * 0.24)).toBeLessThan(0.01);
    expect(rms(out, FS * 0.27, FS * 0.36)).toBeGreaterThan(0.2);
    expect(rms(out, FS * 0.4, FS * 0.48)).toBeGreaterThan(0.2);
    expect(rms(out, FS * 0.53, FS * 0.6)).toBeLessThan(0.01);
  });

  it('follows the clock bpm (same pattern, half tempo ⇒ the closed step starts later)', () => {
    const dsp = new StutterGate(FS);
    dsp.setClock({ time: 0, beat: 0, bpm: 60 });
    dsp.set({ pattern: 0, rate: 0.25, depth: 1, mix: 1 });
    const src = sine(220, 1.2, 0.5);
    const [out] = run(dsp, [src, src], 1.2);
    expect(rms(out, FS * 0.3, FS * 0.46)).toBeLessThan(0.01); // step 1: 0.25–0.5 s at 60 bpm
    expect(rms(out, FS * 0.08, FS * 0.22)).toBeGreaterThan(0.2);
    expect(rms(out, FS * 0.55, FS * 0.72)).toBeGreaterThan(0.2);
  });

  it('repeats the captured slice for beat-repeat patterns (audio keeps sounding after the source stops)', () => {
    const dsp = new StutterGate(FS);
    dsp.setClock(CLOCK);
    dsp.set({ pattern: 3, rate: 0.25, depth: 1, mix: 1 });
    const n = Math.round(1.0 * FS);
    const src = sine(440, 0.125, 0.5);
    const [out] = run(dsp, [src, src], 1.0);
    // The source is only present in the first 1/16; steps 1–3 replay it (0.125–0.5 s).
    expect(rms(out, FS * 0.13, FS * 0.48)).toBeGreaterThan(0.15);
    expect(rms(out, FS * 0.55, FS * 0.6)).toBeLessThan(0.01); // next beat: silent source, quiet slice
    expect(finite(out)).toBe(true);
    expect(n).toBeGreaterThan(0);
  });

  it('is bit-for-bit deterministic and dry with Mix 0', () => {
    const src = mixSignal(0.9, 0.3);
    const a = new StutterGate(FS);
    a.setClock(CLOCK);
    a.set({ pattern: 4, rate: 0.25, depth: 0.8, mix: 0.7 });
    const b = new StutterGate(FS);
    b.setClock(CLOCK);
    b.set({ pattern: 4, rate: 0.25, depth: 0.8, mix: 0.7 });
    const [al] = run(a, src, 0.9);
    const [bl] = run(b, src, 0.9);
    expect(al).toEqual(bl);
    const dry = new StutterGate(FS);
    dry.setClock(CLOCK);
    dry.set({ pattern: 4, rate: 0.25, mix: 0 });
    const [d] = run(dry, [src[0], src[1]], 0.9);
    for (let i = 0; i < Math.round(0.9 * FS); i += 71) expect(d[i]).toBeCloseTo(src[0][i], 6);
  });

  it('Phase-locks when the clock anchor moves (render starts from beat 4)', () => {
    const dsp = new StutterGate(FS);
    dsp.setClock({ time: 0, beat: 4, bpm: 120 }); // beat 4 is a multiple of 16 steps here: same as beat 0
    dsp.set({ pattern: 0, rate: 0.25, depth: 1, mix: 1 });
    const src = sine(220, 1.0, 0.5);
    const [out] = run(dsp, [src, src], 1.0);
    expect(rms(out, FS * 0.15, FS * 0.24)).toBeLessThan(0.01);
    expect(rms(out, FS * 0.27, FS * 0.36)).toBeGreaterThan(0.2);
  });
});

describe('MonkeyMoa DSP — Thickener, Cloud Reverb, Wide Chorus, Bass Bloom, Auto Pan', () => {
  it('Thickener adds density and harmonics, honours Mix 0 and stays finite', () => {
    const src = sine(220, 1.4, 0.3);
    const dsp = new Thickener(FS);
    dsp.set({ amount: 0.7, color: 0.5, mix: 1, output: 0 });
    const [out] = run(dsp, [src, src], 1.4);
    expect(finite(out)).toBe(true);
    expect(rms(out, FS * 0.5, FS * 1.4)).toBeGreaterThan(rms(src, FS * 0.5, FS * 1.4) * 1.03);
    expect(peak(out)).toBeLessThan(2);
    // Not just a gain: the waveform is reshaped (difference from a scaled sine is audible).
    let resid = 0;
    let sig = 0;
    const gain = rms(out, FS * 0.5, FS * 1.4) / rms(src, FS * 0.5, FS * 1.4);
    for (let i = FS * 0.5; i < FS * 1.4; i++) {
      const e = out[i] - src[i] * gain;
      resid += e * e;
      sig += out[i] * out[i];
    }
    // ~7–8 % THD (0.6 % of the power is harmonic: a third harmonic at 660 Hz plus a little fifth).
    expect(resid / sig).toBeGreaterThan(0.005);
    const dry = new Thickener(FS);
    dry.set({ amount: 0.8, mix: 0 });
    const [d] = run(dry, [src, src], 1.4);
    for (let i = 0; i < src.length; i += 89) expect(d[i]).toBeCloseTo(src[i], 6);
  });

  it('Cloud Reverb rings a long, wide, decaying stereo tail from an impulse', () => {
    const n = Math.round(1.6 * FS);
    const l = new Float32Array(n);
    const r = new Float32Array(n);
    l[0] = 0.8;
    r[0] = 0.8;
    const dsp = new CloudReverb(FS);
    dsp.set({ size: 0.7, decay: 4, tone: 0.55, predelay: 12, mod: 0.4, mix: 1 });
    const [ol, or] = run(dsp, [l, r], 1.6);
    expect(finite(ol, or)).toBe(true);
    expect(rms(ol, FS * 0.05, FS * 0.2)).toBeGreaterThan(0.003);
    expect(rms(ol, FS * 1.1, FS * 1.6)).toBeGreaterThan(1e-4); // tail still ringing after 1 s
    expect(rms(ol, FS * 1.1, FS * 1.6)).toBeLessThan(rms(ol, FS * 0.05, FS * 0.2)); // decays
    // Lush stereo: the channels are decorrelated.
    let diff = 0;
    for (let i = FS * 0.05; i < FS * 0.8; i++) diff += (ol[i] - or[i]) ** 2;
    expect(Math.sqrt(diff / (FS * 0.75))).toBeGreaterThan(0.002);
    // Longer decay = more late energy; Mix 0 = dry.
    const shorter = new CloudReverb(FS);
    shorter.set({ size: 0.7, decay: 1.2, tone: 0.55, predelay: 12, mod: 0.4, mix: 1 });
    const [os] = run(shorter, [l, r], 1.6);
    expect(rms(ol, FS * 0.8, FS * 1.6)).toBeGreaterThan(rms(os, FS * 0.8, FS * 1.6) * 1.5);
    const dry = new CloudReverb(FS);
    dry.set({ mix: 0, decay: 4 });
    const [d] = run(dry, [l, r], 1.6);
    expect(d[0]).toBeCloseTo(0.8, 6);
    expect(peak(d, 1, 500)).toBeLessThan(1e-7);
  });

  it('Wide Chorus widens and modulates a mono source, while Mix 0 is dry', () => {
    const src = sine(440, 1.5, 0.3);
    const dsp = new WideChorus(FS);
    dsp.set({ rate: 0.8, depth: 0.6, feedback: 0.15, mix: 0.5 });
    const [ol, or] = run(dsp, [src, src], 1.5);
    expect(finite(ol, or)).toBe(true);
    expect(rms(ol, FS * 0.5, FS * 1.5)).toBeGreaterThan(0.05);
    let diff = 0;
    for (let i = FS * 0.5; i < FS * 1.5; i++) diff += (ol[i] - or[i]) ** 2;
    expect(Math.sqrt(diff / FS)).toBeGreaterThan(0.01); // mono in, wide stereo out
    const dry = new WideChorus(FS);
    dry.set({ mix: 0 });
    const [d] = run(dry, [src, src], 1.5);
    for (let i = 0; i < src.length; i += 83) expect(d[i]).toBeCloseTo(src[i], 6);
  });

  it('Bass Bloom lifts lows and adds harmonics while leaving highs almost untouched', () => {
    const low = sine(60, 1.4, 0.2);
    const high = sine(6000, 1.4, 0.2);
    const dsp = new BassBloom(FS);
    dsp.set({ freq: 120, gain: 12, harmonics: 0.4, mix: 1 });
    const [lo] = run(dsp, [low, low], 1.4);
    expect(rms(lo, FS * 0.4, FS * 1.4)).toBeGreaterThan(rms(low, FS * 0.4, FS * 1.4) * 1.5);
    const dsp2 = new BassBloom(FS);
    dsp2.set({ freq: 120, gain: 12, harmonics: 0.4, mix: 1 });
    const [hi] = run(dsp2, [high, high], 1.4);
    const ratio = rms(hi, FS * 0.4, FS * 1.4) / rms(high, FS * 0.4, FS * 1.4);
    expect(Math.abs(ratio - 1)).toBeLessThan(0.02);
    const dry = new BassBloom(FS);
    dry.set({ gain: 18, mix: 0 });
    const [d] = run(dry, [low, low], 1.4);
    for (let i = 0; i < low.length; i += 79) expect(d[i]).toBeCloseTo(low[i], 6);
  });

  it('Auto Pan moves a steady signal left and right with equal power', () => {
    const n = Math.round(1.0 * FS);
    const dc = new Float32Array(n).fill(0.25);
    const dsp = new AutoPan(FS);
    dsp.set({ rate: 2, depth: 1, shape: 0 });
    const [ol, or] = run(dsp, [dc, dc], 1.0);
    // rate 2 Hz → sin phase peaks at t = 0.125 s (hard right), troughs at 0.375 s (hard left).
    const atPeak = Math.round(0.125 * FS);
    const atTrough = Math.round(0.375 * FS);
    expect(Math.abs(ol[atPeak])).toBeLessThan(0.005);
    expect(or[atPeak]).toBeGreaterThan(0.32);
    expect(ol[atTrough]).toBeGreaterThan(0.32);
    expect(Math.abs(or[atTrough])).toBeLessThan(0.005);
    // Equal power: L² + R² stays 2 × input².
    for (let i = 100; i < n - 100; i += 211) expect(ol[i] ** 2 + or[i] ** 2).toBeCloseTo(2 * 0.25 ** 2, 2);
    // Shapes differ: at 45° a triangle is 0.5, while a sine is ≈ 0.707 (more pan, less left).
    const tri = new AutoPan(FS);
    tri.set({ rate: 1, depth: 1, shape: 1 });
    const [tl, tr] = run(tri, [dc, dc], 0.3);
    const sin = new AutoPan(FS);
    sin.set({ rate: 1, depth: 1, shape: 0 });
    const [sl, sr] = run(sin, [dc, dc], 0.3);
    const q = Math.round(0.125 * FS);
    expect(tl[q]).toBeGreaterThan(sl[q] + 0.02); // triangle pans less to the right than a sine at 45°
    expect(tr[q]).toBeLessThan(sr[q] - 0.01);
    expect(tl[q] ** 2 + tr[q] ** 2).toBeCloseTo(2 * 0.25 ** 2, 2);
    expect(finite(ol, or, tl, tr)).toBe(true);
  });
});

describe('MonkeyMoa DSP — Tempo Echo & Moa Limiter', () => {
  it('Tempo Echo: ping-pong at the clock tempo (1/8 at 120 bpm = 0.25 s), feedback and dry at Mix 0', () => {
    const dsp = new TempoEcho(FS);
    dsp.setClock({ time: 0, beat: 0, bpm: 120 });
    dsp.set({ time: 0.5, feedback: 0.5, tone: 1, mode: 0, mix: 1 });
    const n = Math.round(1.0 * FS);
    const l = new Float32Array(n);
    const r = new Float32Array(n);
    l[0] = 1;
    r[0] = 1;
    const [ol, or] = run(dsp, [l, r], 1.0);
    const d = 0.25 * FS;
    expect(ol[d - 2]).toBeLessThan(0.01);
    expect(Math.abs(ol[d])).toBeGreaterThan(0.9); // first echo on the left
    expect(Math.abs(or[d])).toBeLessThan(0.05);
    expect(Math.abs(or[2 * d])).toBeGreaterThan(0.15); // second echo bounces to the right
    expect(Math.abs(ol[2 * d])).toBeLessThan(0.05);
    expect(Math.abs(ol[3 * d])).toBeGreaterThan(0.02); // feedback keeps going
    expect(finite(ol, or)).toBe(true);
    // Half the tempo → twice the delay.
    const slow = new TempoEcho(FS);
    slow.setClock({ time: 0, beat: 0, bpm: 60 });
    slow.set({ time: 0.5, feedback: 0, tone: 1, mode: 0, mix: 1 });
    const [sl] = run(slow, [l, r], 1.0);
    expect(Math.abs(sl[0.5 * FS])).toBeGreaterThan(0.9);
    expect(Math.abs(sl[0.25 * FS])).toBeLessThan(0.01);
    const dry = new TempoEcho(FS);
    dry.setClock({ time: 0, beat: 0, bpm: 120 });
    dry.set({ time: 0.5, feedback: 0.5, mix: 0 });
    const [dd] = run(dry, [l, r], 1.0);
    expect(dd[0]).toBeCloseTo(1, 6);
    expect(peak(dd, 1, 200)).toBeLessThan(1e-7);
  });

  it('Tempo Echo stereo mode keeps left and right independent; mono mode centres the repeats', () => {
    const n = Math.round(0.6 * FS);
    const l = new Float32Array(n);
    const r = new Float32Array(n);
    l[0] = 1;
    const st = new TempoEcho(FS);
    st.setClock({ time: 0, beat: 0, bpm: 120 });
    st.set({ time: 0.5, feedback: 0.4, tone: 1, mode: 1, mix: 1 });
    const [ol, or] = run(st, [l, r], 0.6);
    const d = 0.25 * FS;
    expect(Math.abs(ol[d])).toBeGreaterThan(0.9);
    expect(peak(or, 0, 300)).toBeLessThan(1e-6);

    const mono = new TempoEcho(FS);
    mono.setClock({ time: 0, beat: 0, bpm: 120 });
    mono.set({ time: 0.5, feedback: 0.4, tone: 1, mode: 2, mix: 1 });
    const [ml, mr] = run(mono, [l, r], 0.6);
    expect(Math.abs(ml[d])).toBeGreaterThan(0.3);
    expect(ml[d]).toBeCloseTo(mr[d], 5);
  });

  it('Moa Limiter holds the ceiling with look-ahead latency and is transparent under it', () => {
    const src = sine(220, 0.8, 1.2);
    const dsp = new MoaLimiter(FS);
    dsp.set({ ceiling: -6, drive: 0, release: 100, lookahead: 3 });
    const lat = dsp.latency;
    expect(lat).toBe(Math.round(0.003 * FS));
    const [out] = run(dsp, [src, src], 0.8);
    expect(peak(out)).toBeLessThanOrEqual(10 ** (-6 / 20) + 1e-4);
    expect(peak(out, FS * 0.3, FS * 0.8)).toBeGreaterThan(0.4); // it is limiting, not muting
    for (let i = 0; i < lat; i++) expect(out[i]).toBe(0);
    expect(dsp.reductionDb).toBeLessThan(-1);

    // Below the ceiling the output is just the input delayed by the look-ahead.
    const quiet = sine(220, 0.5, 0.2);
    const hp = new MoaLimiter(FS);
    hp.set({ ceiling: -1, drive: 0, release: 100, lookahead: 3 });
    const [hq] = run(hp, [quiet, quiet], 0.5);
    for (let i = 0; i < 4000; i += 13) expect(hq[i + hp.latency]).toBeCloseTo(quiet[i], 5);

    // Drive pushes the signal into the limiter and the ceiling still holds.
    const drv = new MoaLimiter(FS);
    drv.set({ ceiling: -6, drive: 12, release: 80, lookahead: 2 });
    const [doq] = run(drv, [quiet, quiet], 0.5);
    expect(peak(doq)).toBeLessThanOrEqual(10 ** (-6 / 20) + 1e-4);
    expect(peak(doq)).toBeGreaterThan(0.4);
  });
});

describe('MonkeyMoa DSP — factory', () => {
  it('registry, factory ids agree, unknown ids return null', () => {
    expect([...MOA_DSP_IDS].sort()).toEqual([...MOA_PLUGIN_IDS].sort());
    expect(MOA_DSP_IDS.length).toBe(MOA_PLUGIN_IDS.length);
    expect(createMoaDsp('nope', FS, {})).toBeNull();
    for (const id of MOA_PLUGIN_IDS) expect(createMoaDsp(id, FS, defaultMoaParams(id))).not.toBeNull();
  });

  it('every plugin processes the default patch without NaN, silence or overflow, deterministically', () => {
    const inp = mixSignal(0.5, 0.22);
    for (const id of MOA_PLUGIN_IDS) {
      const a = createMoaDsp(id, FS, defaultMoaParams(id))!;
      const b = createMoaDsp(id, FS, defaultMoaParams(id))!;
      if (id === 'stutter' || id === 'echo') {
        a.setClock?.({ time: 0, beat: 0, bpm: 120 });
        b.setClock?.({ time: 0, beat: 0, bpm: 120 });
      }
      const [al, ar] = run(a, inp, 0.5);
      const [bl, br] = run(b, inp, 0.5);
      expect(finite(al, ar), id).toBe(true);
      expect(rms(al, 0, al.length) + rms(ar, 0, ar.length), id).toBeGreaterThan(0.01);
      expect(peak(al, 0, al.length), id).toBeLessThan(20);
      expect(peak(ar, 0, ar.length), id).toBeLessThan(20);
      expect(al, id).toEqual(bl);
      expect(ar, id).toEqual(br);
    }
  });

  it('all effect sizes work in odd-sized blocks (no block-boundary assumptions)', () => {
    const inp = mixSignal(0.37, 0.25);
    for (const id of ['tuneup', 'glue', 'stutter', 'thickener', 'cloud', 'echo', 'chorus', 'limiter', 'bass', 'autopan']) {
      const a = createMoaDsp(id, FS, defaultMoaParams(id))!;
      if (id === 'stutter' || id === 'echo') a.setClock?.({ time: 0, beat: 0, bpm: 120 });
      const [al] = run(a, inp, 0.37, { block: 97 });
      const b = createMoaDsp(id, FS, defaultMoaParams(id))!;
      if (id === 'stutter' || id === 'echo') b.setClock?.({ time: 0, beat: 0, bpm: 120 });
      const [bl] = run(b, inp, 0.37, { block: 128 });
      expect(finite(al), id).toBe(true);
      // The DSP must be block-size independent (same result for any render quantum).
      let worst = 0;
      for (let i = 0; i < al.length; i++) worst = Math.max(worst, Math.abs(al[i] - bl[i]));
      expect(worst, id).toBeLessThan(1e-4);
    }
  });
});
