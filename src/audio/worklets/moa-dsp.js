// MonkeyMoa Plugin Suite DSP. Plain JavaScript on purpose: this text is copied verbatim into the
// AudioWorklet (imported with ?raw by moa.worklet.ts) and also imported by the tests, so live
// playback, offline WAV export and the unit tests run the very same code. Self-contained.
//
// Every effect has: constructor(fs), set(params), process(input, output, nowSeconds?) and (for the
// tempo-synced ones) setClock({ time, beat, bpm }). `input`/`output` are arrays of Float32Array
// channels. Param messages arrive from the main thread; nothing here touches the network or timers.

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const dbToGain = (db) => Math.pow(10, db / 20);
const param = (p, k, d) => (p && typeof p[k] === 'number' && Number.isFinite(p[k]) ? p[k] : d);
const onePole = (freq, fs) => 1 - Math.exp((-TAU * Math.max(1, freq)) / fs);

/** A transposed direct-form-II RBJ biquad. */
class Biquad {
  constructor() {
    this.b0 = 1;
    this.b1 = 0;
    this.b2 = 0;
    this.a1 = 0;
    this.a2 = 0;
    this.z1 = 0;
    this.z2 = 0;
  }
  setLowpass(fs, f, q = 0.70710678) {
    const w = (TAU * clamp(f, 10, fs * 0.45)) / fs;
    const cs = Math.cos(w);
    const al = Math.sin(w) / (2 * q);
    const a0 = 1 + al;
    this.b0 = (1 - cs) / 2 / a0;
    this.b1 = (1 - cs) / a0;
    this.b2 = this.b0;
    this.a1 = (-2 * cs) / a0;
    this.a2 = (1 - al) / a0;
  }
  setHighpass(fs, f, q = 0.70710678) {
    const w = (TAU * clamp(f, 10, fs * 0.45)) / fs;
    const cs = Math.cos(w);
    const al = Math.sin(w) / (2 * q);
    const a0 = 1 + al;
    this.b0 = (1 + cs) / 2 / a0;
    this.b1 = -(1 + cs) / a0;
    this.b2 = this.b0;
    this.a1 = (-2 * cs) / a0;
    this.a2 = (1 - al) / a0;
  }
  process(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

// ---------------------------------------------------------------------------------------------------
// Tune Up — monophonic scale-aware pitch correction (Auto-Tune style)
// ---------------------------------------------------------------------------------------------------

// Same order as SCALE_NAMES in moaPlugins.ts (Chromatic, Major, natural minor, Dorian, Mixolydian,
// major pentatonic, minor pentatonic, Blues).
export const TUNE_SCALES = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 8, 10],
  [0, 2, 3, 5, 7, 9, 10],
  [0, 2, 4, 5, 7, 9, 10],
  [0, 2, 4, 7, 9],
  [0, 3, 5, 7, 10],
  [0, 3, 5, 6, 7, 10],
];

/**
 * Real monophonic pitch correction:
 *  1. YIN pitch detection on a decimated (≈12 kHz) copy of the input, every ~7 ms, with an RMS gate
 *     and a periodicity threshold; the detected pitch is snapped to the nearest note of the key the
 *     user picked, and a target pitch ratio is derived from the distance in semitones × Amount.
 *  2. A two-tap granular delay-line pitch shifter shifts the signal by that ratio (two crossfaded
 *     read heads sweeping a 50 ms window). The ratio is smoothed with the Speed time constant and
 *     relaxes back to 1 when the note stops (unvoiced / silence).
 * It is honest about being a real-time monophonic shifter, not a studio formant-correcting engine:
 * no formants preserved, chords and noise aren't detected, about 50–100 ms of latency, some warble on
 * strong corrections. In tune notes (ratio = 1) pass through untouched.
 */
export class TuneUp {
  constructor(fs) {
    this.fs = fs;
    this.key = 0;
    this.scale = 1;
    this.amount = 0.85;
    this.speed = 30;
    this.mix = 1;
    this.mixS = 1;
    this.started = false;
    this.ratio = 1;
    this.target = 1;
    this.shiftWet = 0;
    this.speedCoef = 1 - Math.exp(-1 / ((30 / 1000) * fs));
    this.shiftCoef = 1 - Math.exp(-1 / (0.008 * fs));
    this.W = Math.max(64, Math.round(fs * 0.05));
    this.ph = 0;
    this.ringSize = 1;
    while (this.ringSize < this.W + 1024) this.ringSize *= 2;
    this.mask = this.ringSize - 1;
    this.bl = new Float32Array(this.ringSize);
    this.br = new Float32Array(this.ringSize);
    this.w = 0;
    // Pitch detector on a decimated signal (~11–12 kHz).
    this.D = Math.max(1, Math.round(fs / 12000));
    this.dsr = fs / this.D;
    this.minTau = Math.max(2, Math.floor(this.dsr / 1100));
    this.maxTau = Math.ceil(this.dsr / 70);
    this.dw = 384;
    this.ysize = 1;
    while (this.ysize < this.dw + this.maxTau + 256) this.ysize *= 2;
    this.ymask = this.ysize - 1;
    this.ybuf = new Float32Array(this.ysize);
    this.yw = 0;
    this.yfill = 0;
    this.acc = 0;
    this.accN = 0;
    this.hop = 0;
    this.hopEvery = 80;
    this.diff = new Float64Array(this.maxTau + 2);
    this.cmnd = new Float64Array(this.maxTau + 2);
    this.xw = new Float64Array(this.dw + this.maxTau + 2);
    this.f0 = 0;
    this.conf = 0;
    this.voiced = false;
  }

  set(p) {
    if (!p) return;
    this.key = clamp(Math.round(param(p, 'key', this.key)), 0, 11);
    this.scale = clamp(Math.round(param(p, 'scale', this.scale)), 0, TUNE_SCALES.length - 1);
    this.amount = clamp(param(p, 'amount', this.amount), 0, 1);
    this.speed = clamp(param(p, 'speed', this.speed), 5, 200);
    this.speedCoef = 1 - Math.exp(-1 / ((this.speed / 1000) * this.fs));
    this.mix = clamp(param(p, 'mix', this.mix), 0, 1);
  }

  /** YIN on the newest `dw + maxTau` decimated samples; sets this.target (pitch ratio) and this.voiced. */
  analyze() {
    const W = this.dw;
    const maxTau = this.maxTau;
    const total = W + maxTau;
    if (this.yfill < total) return;
    const x = this.xw;
    for (let j = 0; j < total; j++) x[j] = this.ybuf[(this.yw - total + j) & this.ymask];
    let sum = 0;
    for (let j = maxTau; j < total; j++) sum += x[j] * x[j];
    const rms = Math.sqrt(sum / W);
    if (rms < 0.003) {
      this.target = 1;
      this.voiced = false;
      this.conf = 0;
      return;
    }
    const d = this.diff;
    for (let tau = 1; tau <= maxTau; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) {
        const e = x[j] - x[j + tau];
        s += e * e;
      }
      d[tau] = s;
    }
    const c = this.cmnd;
    c[1] = 1;
    let run = d[1];
    for (let tau = 2; tau <= maxTau; tau++) {
      run += d[tau];
      c[tau] = (d[tau] * tau) / (run || 1e-12);
    }
    let best = -1;
    let bestVal = 1e9;
    for (let tau = this.minTau; tau < maxTau; tau++) {
      if (c[tau] < bestVal) {
        bestVal = c[tau];
        best = tau;
      }
      // First dip under the YIN threshold that is a local minimum wins (avoids octave errors).
      if (c[tau] < 0.15 && c[tau] <= c[tau - 1] && c[tau] <= c[tau + 1]) {
        best = tau;
        bestVal = c[tau];
        break;
      }
    }
    if (best < 0 || bestVal > 0.3) {
      this.target = 1;
      this.voiced = false;
      this.conf = 0;
      return;
    }
    let tauEst = best;
    if (best > 1 && best < maxTau) {
      const a = c[best - 1];
      const b = c[best];
      const e = c[best + 1];
      const den = a - 2 * b + e;
      if (Math.abs(den) > 1e-12) tauEst = best + (0.5 * (a - e)) / den;
    }
    const f0 = this.dsr / tauEst;
    if (!(f0 > 45 && f0 < 1800)) {
      this.target = 1;
      this.voiced = false;
      return;
    }
    const midi = 69 + 12 * Math.log2(f0 / 440);
    const scale = TUNE_SCALES[this.scale];
    const base = Math.floor(midi);
    let bestNote = midi;
    let bestDist = 1e9;
    for (let m = base - 12; m <= base + 12; m++) {
      const pc = (((m - this.key) % 12) + 12) % 12;
      let ok = false;
      for (let k = 0; k < scale.length; k++) if (scale[k] === pc) ok = true;
      if (!ok) continue;
      const dist = Math.abs(m - midi);
      if (dist < bestDist) {
        bestDist = dist;
        bestNote = m;
      }
    }
    const semis = (bestNote - midi) * this.amount;
    this.target = Math.pow(2, semis / 12);
    this.voiced = true;
    this.conf = 1 - bestVal;
    this.f0 = f0;
  }

  read(buf, w, delay) {
    const pos = w - delay;
    const i0 = Math.floor(pos);
    const f = pos - i0;
    const m = this.mask;
    return buf[i0 & m] * (1 - f) + buf[(i0 + 1) & m] * f;
  }

  process(input, output) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const fs = this.fs;
    const W = this.W;
    const mask = this.mask;
    if (!this.started) {
      this.started = true;
      this.mixS = this.mix;
    }
    const mixK = 1 - Math.exp(-n / (0.015 * fs));
    this.mixS += (this.mix - this.mixS) * mixK;
    const mix = clamp(this.mixS, 0, 1);
    for (let i = 0; i < n; i++) {
      const l = inL[i];
      const r = inR[i];
      this.bl[this.w] = l;
      this.br[this.w] = r;
      this.acc += (l + r) * 0.5;
      this.accN++;
      if (this.accN >= this.D) {
        this.ybuf[this.yw] = this.acc / this.D;
        this.yw = (this.yw + 1) & this.ymask;
        this.yfill++;
        this.acc = 0;
        this.accN = 0;
        if (++this.hop >= this.hopEvery) {
          this.hop = 0;
          if (this.amount > 0.0005) this.analyze();
          else {
            this.target = 1;
            this.voiced = false;
          }
        }
      }
      this.ratio += (this.target - this.ratio) * this.speedCoef;
      const wantShift = this.amount > 0.0005 && Math.abs(this.ratio - 1) > 0.0008 ? 1 : 0;
      this.shiftWet += (wantShift - this.shiftWet) * this.shiftCoef;
      const wet = this.shiftWet * mix;
      let ol = l;
      let or = r;
      if (wet > 1e-4) {
        this.ph += (1 - this.ratio) / W;
        this.ph -= Math.floor(this.ph);
        const d1 = this.ph * W;
        const p2 = this.ph + 0.5 >= 1 ? this.ph - 0.5 : this.ph + 0.5;
        const d2 = p2 * W;
        const w1 = 1 - Math.abs(2 * this.ph - 1);
        const w2 = 1 - w1;
        const sl = this.read(this.bl, this.w, d1) * w1 + this.read(this.bl, this.w, d2) * w2;
        const sr = this.read(this.br, this.w, d1) * w1 + this.read(this.br, this.w, d2) * w2;
        ol = l + (sl - l) * wet;
        or = r + (sr - r) * wet;
      }
      outL[i] = ol;
      if (outR !== outL) outR[i] = or;
      this.w = (this.w + 1) & mask;
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Multiband Glue — OTT style three-band upward + downward compression
// ---------------------------------------------------------------------------------------------------

/** Linkwitz-Riley style 4th-order 3-way splitter (LP4 low / BP4 mid / HP4 high). */
class Crossover3 {
  constructor(fs, lo, hi) {
    this.lpLo = [new Biquad(), new Biquad()];
    this.hpLo = [new Biquad(), new Biquad()];
    this.lpHi = [new Biquad(), new Biquad()];
    this.hpHi = [new Biquad(), new Biquad()];
    for (const f of this.lpLo) f.setLowpass(fs, lo);
    for (const f of this.hpLo) f.setHighpass(fs, lo);
    for (const f of this.lpHi) f.setLowpass(fs, hi);
    for (const f of this.hpHi) f.setHighpass(fs, hi);
    this.lo = 0;
    this.mi = 0;
    this.hi = 0;
  }
  split(x) {
    const low = this.lpLo[1].process(this.lpLo[0].process(x));
    const hp = this.hpLo[1].process(this.hpLo[0].process(x));
    const mid = this.lpHi[1].process(this.lpHi[0].process(hp));
    const high = this.hpHi[1].process(this.hpHi[0].process(hp));
    this.lo = low;
    this.mi = mid;
    this.hi = high;
  }
}

export class MultibandGlue {
  constructor(fs) {
    this.fs = fs;
    this.depth = 0.6;
    this.upward = 0.5;
    this.release = 120;
    this.tone = 0;
    this.output = 0;
    this.mix = 1;
    this.depthS = 0.6;
    this.upS = 0.5;
    this.toneS = 0;
    this.outS = 0;
    this.mixS = 1;
    this.started = false;
    this.rCoef = Math.exp(-1 / (0.12 * fs));
    this.aCoef = Math.exp(-1 / (0.004 * fs));
    this.xo = [new Crossover3(fs, 120, 2800), new Crossover3(fs, 120, 2800)];
    this.env = [new Float64Array(3), new Float64Array(3)];
    this.thr = -24;
  }

  set(p) {
    if (!p) return;
    this.depth = clamp(param(p, 'depth', this.depth), 0, 1);
    this.upward = clamp(param(p, 'upward', this.upward), 0, 1);
    this.release = clamp(param(p, 'release', this.release), 20, 500);
    this.rCoef = Math.exp(-1 / ((this.release / 1000) * this.fs));
    this.tone = clamp(param(p, 'tone', this.tone), -1, 1);
    this.output = clamp(param(p, 'output', this.output), -12, 12);
    this.mix = clamp(param(p, 'mix', this.mix), 0, 1);
  }

  process(input, output) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const k = 1 - Math.exp(-n / (0.02 * this.fs));
    if (!this.started) {
      this.started = true;
      this.depthS = this.depth;
      this.upS = this.upward;
      this.toneS = this.tone;
      this.outS = this.output;
      this.mixS = this.mix;
    }
    this.depthS += (this.depth - this.depthS) * k;
    this.upS += (this.upward - this.upS) * k;
    this.toneS += (this.tone - this.toneS) * k;
    this.outS += (this.output - this.outS) * k;
    this.mixS += (this.mix - this.mixS) * k;
    const depth = clamp(this.depthS, 0, 1);
    const up = clamp(this.upS, 0, 1);
    const mix = clamp(this.mixS, 0, 1);
    const loGain = dbToGain(-this.toneS * 4);
    const hiGain = dbToGain(this.toneS * 4);
    const outGain = dbToGain(this.outS);
    const thr = this.thr;
    const aC = this.aCoef;
    const rC = this.rCoef;
    for (let c = 0; c < 2; c++) {
      const inp = c === 0 ? inL : inR;
      const out = c === 0 ? outL : outR;
      const xo = this.xo[c];
      const env = this.env[c];
      for (let i = 0; i < n; i++) {
        const x = inp[i];
        xo.split(x);
        const bands = [xo.lo, xo.mi, xo.hi];
        let wet = 0;
        for (let b = 0; b < 3; b++) {
          const v = bands[b];
          const a = Math.abs(v);
          env[b] = a > env[b] ? a + (env[b] - a) * aC : a + (env[b] - a) * rC;
          let y = v;
          if (depth > 0) {
            const lvl = 20 * Math.log10(Math.max(1e-8, env[b]));
            const over = Math.max(0, lvl - thr);
            const under = Math.min(30, Math.max(0, thr - lvl));
            const gdb = (-0.75 * over + 0.8 * up * under) * depth;
            y = v * Math.pow(10, gdb / 20);
          }
          wet += y * (b === 0 ? loGain : b === 2 ? hiGain : 1);
        }
        wet *= outGain;
        out[i] = x + (wet - x) * mix;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Stutter Gate — Gross Beat style tempo gate / stutter
// ---------------------------------------------------------------------------------------------------

// 16 steps each: 0 = closed, 1 = open, 2 = repeat the slice captured in the previous open step.
// Same order as STUTTER_PATTERN_NAMES in moaPlugins.ts.
export const STUTTER_PATTERNS = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0], // Trance Gate
  [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], // Offbeat Gate
  [1, 1, 2, 2, 1, 1, 2, 2, 1, 1, 2, 2, 1, 1, 2, 2], // 8th Chop
  [1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2, 1, 2, 2, 2], // Beat Repeat
  [1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], // Stutter Roll
];

export class StutterGate {
  constructor(fs) {
    this.fs = fs;
    this.pattern = 0;
    this.rate = 0.25;
    this.depth = 1;
    this.mix = 1;
    this.depthS = 1;
    this.mixS = 1;
    this.started = false;
    this.bpm = 120;
    this.originTime = 0;
    this.originBeat = 0;
    this.time = 0;
    this.cap = 1;
    while (this.cap < Math.ceil(fs * 2.2)) this.cap *= 2;
    this.cmask = this.cap - 1;
    this.hl = new Float32Array(this.cap);
    this.hr = new Float32Array(this.cap);
    this.hw = 0;
    this.step = null;
    this.mode = 0;
    this.stepStart = 0;
    this.repStart = 0;
    this.repPos = 0;
    this.repLen = 0;
    this.stepPos = 0;
    this.stepLen = 0;
    this.fadeIn = 0;
    this.fadeOut = 0;
  }

  set(p) {
    if (!p) return;
    this.pattern = clamp(Math.round(param(p, 'pattern', this.pattern)), 0, STUTTER_PATTERNS.length - 1);
    this.rate = clamp(param(p, 'rate', this.rate), 0.05, 4);
    this.depth = clamp(param(p, 'depth', this.depth), 0, 1);
    this.mix = clamp(param(p, 'mix', this.mix), 0, 1);
  }

  setClock(c) {
    if (!c) return;
    this.bpm = clamp(c.bpm > 0 ? c.bpm : 120, 20, 400);
    this.originTime = c.time;
    this.originBeat = c.beat;
  }

  process(input, output, now) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const fs = this.fs;
    const t0 = now === undefined ? this.time : now;
    const k = 1 - Math.exp(-n / (0.02 * fs));
    if (!this.started) {
      this.started = true;
      this.depthS = this.depth;
      this.mixS = this.mix;
    }
    this.depthS += (this.depth - this.depthS) * k;
    this.mixS += (this.mix - this.mixS) * k;
    const depth = clamp(this.depthS, 0, 1);
    const mix = clamp(this.mixS, 0, 1);
    const pat = STUTTER_PATTERNS[this.pattern];
    const stepB = Math.max(0.05, this.rate);
    const bpm = this.bpm;
    const stepLenNow = Math.max(8, Math.round(((stepB * 60) / bpm) * fs));
    for (let i = 0; i < n; i++) {
      const l = inL[i];
      const r = inR[i];
      const t = t0 + i / fs;
      const beat = this.originBeat + ((t - this.originTime) * bpm) / 60;
      const stepNow = Math.floor(beat / stepB + 1e-7);
      if (stepNow !== this.step) {
        const prevMode = this.step === null ? 0 : this.mode;
        const mode = pat[((stepNow % 16) + 16) % 16];
        this.step = stepNow;
        this.stepLen = stepLenNow;
        this.stepPos = 0;
        if (mode === 1 && prevMode === 1) this.fadeIn = 0;
        else this.fadeIn = Math.min(48, Math.floor(stepLenNow * 0.25));
        const nextMode = pat[(((stepNow + 1) % 16) + 16) % 16];
        if (mode === 1 && nextMode === 1) this.fadeOut = 0;
        else this.fadeOut = Math.min(48, Math.floor(stepLenNow * 0.25));
        if (mode === 2) {
          if (prevMode !== 2) {
            this.repStart = this.stepStart;
            const have = this.hw - this.repStart;
            this.repLen = Math.max(0, Math.min(have, stepLenNow, this.cap - 8));
          }
          this.repPos = 0;
          this.mode = this.repLen > 0 ? 2 : 1;
        } else this.mode = mode;
        this.stepStart = this.hw;
      }
      // History of the dry input (needed by the repeat steps).
      const hi = this.hw & this.cmask;
      this.hl[hi] = l;
      this.hr[hi] = r;
      this.hw++;
      let wl = l;
      let wr = r;
      if (this.mode === 0) {
        wl = l * (1 - depth);
        wr = r * (1 - depth);
      } else if (this.mode === 2) {
        if (this.repPos < this.repLen) {
          const ri = (this.repStart + this.repPos) & this.cmask;
          wl = this.hl[ri];
          wr = this.hr[ri];
        } else {
          wl = 0;
          wr = 0;
        }
        this.repPos++;
      }
      let env = 1;
      if (this.fadeIn > 0 && this.stepPos < this.fadeIn && this.mode !== 0) env *= this.stepPos / this.fadeIn;
      if (this.fadeOut > 0 && this.mode !== 0) {
        const left = this.stepLen - 1 - this.stepPos;
        if (left < this.fadeOut) env *= Math.max(0, left) / this.fadeOut;
      }
      this.stepPos++;
      const wl2 = wl * env;
      const wr2 = wr * env;
      outL[i] = l + (wl2 - l) * mix;
      if (outR !== outL) outR[i] = r + (wr2 - r) * mix;
    }
    this.time = t0 + n / fs;
  }
}

// ---------------------------------------------------------------------------------------------------
// Thickener — Soundgoodizer style saturation + compression + tone macro
// ---------------------------------------------------------------------------------------------------

export class Thickener {
  constructor(fs) {
    this.fs = fs;
    this.amount = 0.55;
    this.color = 0.5;
    this.mix = 1;
    this.output = 0;
    this.amountS = 0.55;
    this.colorS = 0.5;
    this.outS = 0;
    this.mixS = 1;
    this.started = false;
    this.lowState = new Float32Array(2);
    this.hiState = new Float32Array(2);
    this.env = new Float32Array(2);
    this.lowK = onePole(250, fs);
    this.hiK = onePole(3000, fs);
    this.aCoef = Math.exp(-1 / (0.006 * fs));
    this.rCoef = Math.exp(-1 / (0.15 * fs));
  }

  set(p) {
    if (!p) return;
    this.amount = clamp(param(p, 'amount', this.amount), 0, 1);
    this.color = clamp(param(p, 'color', this.color), 0, 1);
    this.mix = clamp(param(p, 'mix', this.mix), 0, 1);
    this.output = clamp(param(p, 'output', this.output), -12, 12);
  }

  process(input, output) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const fs = this.fs;
    const k = 1 - Math.exp(-n / (0.02 * fs));
    if (!this.started) {
      this.started = true;
      this.amountS = this.amount;
      this.colorS = this.color;
      this.outS = this.output;
      this.mixS = this.mix;
    }
    this.amountS += (this.amount - this.amountS) * k;
    this.colorS += (this.color - this.colorS) * k;
    this.outS += (this.output - this.outS) * k;
    this.mixS += (this.mix - this.mixS) * k;
    const amount = clamp(this.amountS, 0, 1);
    const color = clamp(this.colorS, 0, 1);
    const mix = clamp(this.mixS, 0, 1);
    const drive = 1 + amount * 6;
    const makeup = dbToGain(amount * 16);
    const ratio = 1 + amount * 3;
    const outGain = dbToGain(this.outS);
    const tone = color * 2 - 1;
    const loGain = dbToGain(-tone * 4);
    const hiGain = dbToGain(tone * 5);
    const thr = -24;
    for (let c = 0; c < 2; c++) {
      const inp = c === 0 ? inL : inR;
      const out = c === 0 ? outL : outR;
      for (let i = 0; i < n; i++) {
        const x = inp[i];
        // Tone tilt: one-pole low shelf + high shelf (warm ← → bright).
        const low = (this.lowState[c] += this.lowK * (x - this.lowState[c]));
        const lp3 = (this.hiState[c] += this.hiK * (x - this.hiState[c]));
        let y = x + (loGain - 1) * low + (hiGain - 1) * (x - lp3);
        // Soft saturation blended in by Amount (Amount 0 leaves the wave alone).
        y = x + ((Math.tanh(y * drive) / drive) - x) * amount;
        // Feed-forward compressor, peak detector.
        const a = Math.abs(y);
        this.env[c] = a > this.env[c] ? a + (this.env[c] - a) * this.aCoef : a + (this.env[c] - a) * this.rCoef;
        const lvl = 20 * Math.log10(Math.max(1e-8, this.env[c]));
        const over = Math.max(0, lvl - thr);
        const g = over > 0 ? Math.pow(10, (-(1 - 1 / ratio) * over) / 20) : 1;
        const wet = y * g * makeup * outGain;
        out[i] = x + (wet - x) * mix;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Cloud Reverb — Super Massive style algorithmic cloud (diffused FDN)
// ---------------------------------------------------------------------------------------------------

export class CloudReverb {
  constructor(fs) {
    this.fs = fs;
    this.size = 0.65;
    this.decay = 3.5;
    this.tone = 0.55;
    this.predelay = 15;
    this.mod = 0.35;
    this.mix = 0.3;
    this.sizeS = 0.65;
    this.decayS = 3.5;
    this.toneS = 0.55;
    this.preS = 15;
    this.modS = 0.35;
    this.mixS = 0.3;
    this.started = false;
    this.modT = 0;
    this.N = 8;
    this.lineBase = [0.0379, 0.0433, 0.0491, 0.0533, 0.0617, 0.0673, 0.0731, 0.0797];
    this.lineFreq = [0.13, 0.17, 0.21, 0.26, 0.31, 0.37, 0.43, 0.51];
    this.lineSign = [1, -1, 1, -1, 1, -1, 1, -1];
    this.outL = [1, 1, 1, 1, -1, -1, -1, -1];
    this.outR = [1, -1, 1, -1, 1, -1, 1, -1];
    const maxScale = 1.35;
    const margin = Math.ceil(fs * 0.003) + 8;
    this.caps = [];
    this.bufs = [];
    this.poss = [];
    this.lens = [];
    this.gains = new Float64Array(8);
    this.lps = new Float64Array(8);
    for (let i = 0; i < 8; i++) {
      const cap = Math.ceil(this.lineBase[i] * maxScale * fs) + margin;
      this.caps.push(cap);
      this.bufs.push(new Float32Array(cap));
      this.poss.push(0);
      this.lens.push(100);
    }
    // Input diffusion: four allpasses per side of the network.
    this.apBase = [0.0031, 0.0067, 0.0113, 0.0179];
    this.apCaps = [];
    this.apBufs = [];
    this.apPoss = [];
    this.apLens = [16, 16, 16, 16];
    for (let i = 0; i < 4; i++) {
      const cap = Math.ceil(this.apBase[i] * maxScale * fs) + 8;
      this.apCaps.push(cap);
      this.apBufs.push(new Float32Array(cap));
      this.apPoss.push(0);
    }
    this.preCap = Math.ceil(fs * 0.13) + 8;
    this.preBuf = new Float32Array(this.preCap);
    this.prePos = 0;
    this.h = new Float64Array(8);
    this.fb = new Float64Array(8);
    this.lastMix = 0.3;
  }

  set(p) {
    if (!p) return;
    this.size = clamp(param(p, 'size', this.size), 0, 1);
    this.decay = clamp(param(p, 'decay', this.decay), 0.3, 12);
    this.tone = clamp(param(p, 'tone', this.tone), 0, 1);
    this.predelay = clamp(param(p, 'predelay', this.predelay), 0, 120);
    this.mod = clamp(param(p, 'mod', this.mod), 0, 1);
    this.mix = clamp(param(p, 'mix', this.mix), 0, 1);
  }

  process(input, output) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const fs = this.fs;
    const k = 1 - Math.exp(-n / (0.03 * fs));
    if (!this.started) {
      this.started = true;
      this.sizeS = this.size;
      this.decayS = this.decay;
      this.toneS = this.tone;
      this.preS = this.predelay;
      this.modS = this.mod;
      this.mixS = this.mix;
    }
    this.sizeS += (this.size - this.sizeS) * k;
    this.decayS += (this.decay - this.decayS) * k;
    this.toneS += (this.tone - this.toneS) * k;
    this.preS += (this.predelay - this.preS) * k;
    this.modS += (this.mod - this.modS) * k;
    this.mixS += (this.mix - this.mixS) * k;
    const mix = clamp(this.mixS, 0, 1);
    const scale = 0.35 + clamp(this.sizeS, 0, 1) * 1.0;
    const decay = Math.max(0.05, this.decayS);
    for (let i = 0; i < 8; i++) {
      const len = Math.max(16, Math.round(this.lineBase[i] * scale * fs));
      this.lens[i] = Math.min(len, this.caps[i] - 4);
      this.gains[i] = Math.min(0.9997, Math.pow(10, (-3 * (this.lens[i] / fs)) / decay));
    }
    const cut = 350 * Math.pow(2, clamp(this.toneS, 0, 1) * 5.1);
    const dampK = onePole(cut, fs);
    const modDepth = clamp(this.modS, 0, 1) * 0.002 * fs;
    for (let i = 0; i < 4; i++) this.apLens[i] = Math.max(4, Math.min(this.apCaps[i] - 4, Math.round(this.apBase[i] * scale * fs)));
    const preLen = Math.min(this.preCap - 4, Math.max(0, Math.round((this.preS / 1000) * fs)));
    const N = 8;
    const invSqrtN = 0.35355339059327373;
    const b = this.bufs;
    const caps = this.caps;
    const pos = this.poss;
    const lens = this.lens;
    const lps = this.lps;
    const gains = this.gains;
    const h = this.h;
    const fb = this.fb;
    let pd = this.prePos;
    for (let s = 0; s < n; s++) {
      const dl = inL[s];
      const dr = inR[s];
      const nowT = this.modT + s / fs;
      let x = (dl + dr) * 0.5;
      // Four Schroeder allpasses (g = 0.62) diffuse the input into a dense cloud.
      for (let a = 0; a < 4; a++) {
        const buf = this.apBufs[a];
        const cap = this.apCaps[a];
        const posA = this.apPoss[a];
        let rp = posA - this.apLens[a];
        if (rp < 0) rp += cap;
        const delayed = buf[rp];
        const v = x + 0.62 * delayed;
        x = delayed - 0.62 * x;
        buf[posA] = v;
        this.apPoss[a] = posA + 1 >= cap ? 0 : posA + 1;
      }
      // Pre-delay.
      let wetIn;
      if (preLen <= 0) {
        wetIn = x;
        this.preBuf[pd] = x;
        pd = pd + 1 >= this.preCap ? 0 : pd + 1;
      } else {
        let rp = pd - preLen;
        if (rp < 0) rp += this.preCap;
        wetIn = this.preBuf[rp];
        this.preBuf[pd] = x;
        pd = pd + 1 >= this.preCap ? 0 : pd + 1;
      }
      // Read the eight delay lines (with a slow modulation of the tap positions).
      for (let i = 0; i < 8; i++) {
        const cap = caps[i];
        const mo = modDepth > 0 ? Math.sin(TAU * (nowT * this.lineFreq[i] + i * 0.618)) * modDepth : 0;
        let rp = pos[i] - lens[i] + mo;
        if (rp < 0) rp += cap;
        else if (rp >= cap) rp -= cap;
        const i0 = Math.floor(rp);
        const fr = rp - i0;
        const buf = b[i];
        const i1 = i0 + 1 >= cap ? 0 : i0 + 1;
        const o = buf[i0] * (1 - fr) + buf[i1] * fr;
        h[i] = o;
        lps[i] += dampK * (o - lps[i]);
        fb[i] = lps[i] * gains[i];
      }
      // Unitary 8×8 Hadamard mix of the feedback (fast Walsh-Hadamard transform).
      let step = 1;
      while (step < N) {
        for (let i = 0; i < N; i += step * 2) {
          for (let j = i; j < i + step; j++) {
            const u = fb[j];
            const v = fb[j + step];
            fb[j] = u + v;
            fb[j + step] = u - v;
          }
        }
        step *= 2;
      }
      for (let i = 0; i < 8; i++) {
        b[i][pos[i]] = fb[i] * invSqrtN + wetIn * 0.5 * this.lineSign[i] * invSqrtN;
        pos[i] = pos[i] + 1 >= caps[i] ? 0 : pos[i] + 1;
      }
      // Stereo tap: two orthogonal ±1 vectors.
      let wl = 0;
      let wr = 0;
      for (let i = 0; i < 8; i++) {
        wl += h[i] * this.outL[i];
        wr += h[i] * this.outR[i];
      }
      wl *= invSqrtN * 1.8;
      wr *= invSqrtN * 1.8;
      outL[s] = dl + (wl - dl) * mix;
      if (outR !== outL) outR[s] = dr + (wr - dr) * mix;
    }
    this.prePos = pd;
    this.modT += n / fs;
    this.lastMix = mix;
  }
}

// ---------------------------------------------------------------------------------------------------
// Tempo Echo — Fruity Delay style tempo-synced feedback echo
// ---------------------------------------------------------------------------------------------------

export class TempoEcho {
  constructor(fs) {
    this.fs = fs;
    this.timeBeats = 0.5;
    this.feedback = 0.4;
    this.tone = 0.6;
    this.mode = 0;
    this.mix = 0.3;
    this.feedbackS = 0.4;
    this.toneS = 0.6;
    this.mixS = 0.3;
    this.started = false;
    this.bpm = 120;
    this.originTime = 0;
    this.originBeat = 0;
    this.time = 0;
    this.cap = Math.ceil(fs * 4.1) + 8;
    this.bl = new Float32Array(this.cap);
    this.br = new Float32Array(this.cap);
    this.p = 0;
    this.lpL = 0;
    this.lpR = 0;
  }

  set(p) {
    if (!p) return;
    this.timeBeats = clamp(param(p, 'time', this.timeBeats), 0.05, 2);
    this.feedback = clamp(param(p, 'feedback', this.feedback), 0, 0.9);
    this.tone = clamp(param(p, 'tone', this.tone), 0, 1);
    this.mode = clamp(Math.round(param(p, 'mode', this.mode)), 0, 2);
    this.mix = clamp(param(p, 'mix', this.mix), 0, 1);
  }

  setClock(c) {
    if (!c) return;
    this.bpm = clamp(c.bpm > 0 ? c.bpm : 120, 20, 400);
    this.originTime = c.time;
    this.originBeat = c.beat;
  }

  process(input, output, now) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const fs = this.fs;
    const t0 = now === undefined ? this.time : now;
    const k = 1 - Math.exp(-n / (0.02 * fs));
    if (!this.started) {
      this.started = true;
      this.feedbackS = this.feedback;
      this.toneS = this.tone;
      this.mixS = this.mix;
    }
    this.feedbackS += (this.feedback - this.feedbackS) * k;
    this.toneS += (this.tone - this.toneS) * k;
    this.mixS += (this.mix - this.mixS) * k;
    const fb = clamp(this.feedbackS, 0, 0.95);
    const mix = clamp(this.mixS, 0, 1);
    const cut = 300 * Math.pow(2, clamp(this.toneS, 0, 1) * 5.3);
    const damp = onePole(cut, fs);
    const d = Math.max(1, Math.min(this.cap - 2, Math.round(((this.timeBeats * 60) / this.bpm) * fs)));
    const cap = this.cap;
    const mode = this.mode;
    let p = this.p;
    let lpL = this.lpL;
    let lpR = this.lpR;
    for (let i = 0; i < n; i++) {
      const l = inL[i];
      const r = inR[i];
      let rp = p - d;
      if (rp < 0) rp += cap;
      const dl = this.bl[rp];
      const dr = this.br[rp];
      lpL += damp * (dl - lpL);
      lpR += damp * (dr - lpR);
      const fl = lpL * fb;
      const fr = lpR * fb;
      let wl;
      let wr;
      if (mode === 0) {
        wl = (l + r) * 0.5 + fr;
        wr = fl;
      } else if (mode === 1) {
        wl = l + fl;
        wr = r + fr;
      } else {
        const m = (l + r) * 0.5;
        wl = m + fl;
        wr = m + fr;
      }
      this.bl[p] = wl;
      this.br[p] = wr;
      p = p + 1 >= cap ? 0 : p + 1;
      outL[i] = l + (dl - l) * mix;
      if (outR !== outL) outR[i] = r + (dr - r) * mix;
    }
    this.p = p;
    this.lpL = lpL;
    this.lpR = lpR;
    this.time = t0 + n / fs;
  }
}

// ---------------------------------------------------------------------------------------------------
// Wide Chorus — lush stereo ensemble chorus
// ---------------------------------------------------------------------------------------------------

export class WideChorus {
  constructor(fs) {
    this.fs = fs;
    this.rate = 0.6;
    this.depth = 0.5;
    this.feedback = 0.12;
    this.mix = 0.5;
    this.rateS = 0.6;
    this.depthS = 0.5;
    this.feedbackS = 0.12;
    this.mixS = 0.5;
    this.started = false;
    this.cap = Math.ceil(fs * 0.045) + 8;
    this.bl = new Float32Array(this.cap);
    this.br = new Float32Array(this.cap);
    this.p = 0;
    this.phase = 0;
    this.base = [0.010, 0.0145, 0.019];
    this.offL = [0, 2.0944, 4.1888];
    this.offR = [0.85, 2.9444, 5.0388];
    this.fbL = 0;
    this.fbR = 0;
  }

  set(p) {
    if (!p) return;
    this.rate = clamp(param(p, 'rate', this.rate), 0.05, 8);
    this.depth = clamp(param(p, 'depth', this.depth), 0, 1);
    this.feedback = clamp(param(p, 'feedback', this.feedback), 0, 0.6);
    this.mix = clamp(param(p, 'mix', this.mix), 0, 1);
  }

  read(buf, p, delay) {
    const cap = this.cap;
    let rp = p - delay;
    while (rp < 0) rp += cap;
    const i0 = Math.floor(rp);
    const fr = rp - i0;
    const i1 = i0 + 1 >= cap ? 0 : i0 + 1;
    return buf[i0] * (1 - fr) + buf[i1] * fr;
  }

  process(input, output) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const fs = this.fs;
    const k = 1 - Math.exp(-n / (0.03 * fs));
    if (!this.started) {
      this.started = true;
      this.rateS = this.rate;
      this.depthS = this.depth;
      this.feedbackS = this.feedback;
      this.mixS = this.mix;
    }
    this.rateS += (this.rate - this.rateS) * k;
    this.depthS += (this.depth - this.depthS) * k;
    this.feedbackS += (this.feedback - this.feedbackS) * k;
    this.mixS += (this.mix - this.mixS) * k;
    const rate = clamp(this.rateS, 0.01, 12);
    const depth = clamp(this.depthS, 0, 1);
    const fb = clamp(this.feedbackS, 0, 0.7);
    const mix = clamp(this.mixS, 0, 1);
    const modDepth = depth * 0.007 * fs;
    const baseSamps = [this.base[0] * fs, this.base[1] * fs, this.base[2] * fs];
    const cap = this.cap;
    let p = this.p;
    let phase = this.phase;
    let fbL = this.fbL;
    let fbR = this.fbR;
    for (let i = 0; i < n; i++) {
      const l = inL[i];
      const r = inR[i];
      this.bl[p] = l + fbL * fb;
      this.br[p] = r + fbR * fb;
      let sl = 0;
      let sr = 0;
      for (let j = 0; j < 3; j++) {
        sl += this.read(this.bl, p, baseSamps[j] + modDepth * Math.sin(phase + this.offL[j]));
        sr += this.read(this.br, p, baseSamps[j] + modDepth * Math.sin(phase + this.offR[j]));
      }
      sl /= 3;
      sr /= 3;
      fbL = sl;
      fbR = sr;
      p = p + 1 >= cap ? 0 : p + 1;
      phase += (TAU * rate) / fs;
      outL[i] = l + (sl - l) * mix;
      if (outR !== outL) outR[i] = r + (sr - r) * mix;
    }
    this.p = p;
    this.phase = phase;
    this.fbL = fbL;
    this.fbR = fbR;
  }
}

// ---------------------------------------------------------------------------------------------------
// Moa Limiter — look-ahead peak limiter with sliding-minimum gain smoothing
// ---------------------------------------------------------------------------------------------------

export class MoaLimiter {
  constructor(fs) {
    this.fs = fs;
    this.ceilingDb = -1;
    this.driveDb = 0;
    this.releaseMs = 150;
    this.lookaheadMs = 3;
    this.maxL = Math.max(4, Math.round(0.010 * fs));
    this.cap = 1;
    while (this.cap < this.maxL * 2 + 16) this.cap *= 2;
    this.mask = this.cap - 1;
    this.hl = new Float32Array(this.cap);
    this.hr = new Float32Array(this.cap);
    this.dqCap = this.maxL + 8;
    this.dqIdx = new Int32Array(this.dqCap);
    this.dqVal = new Float32Array(this.dqCap);
    this.box = new Float32Array(this.maxL + 2);
    this.L = Math.max(1, Math.min(this.maxL, Math.round((this.lookaheadMs * fs) / 1000)));
    this.n = 0;
    this.g = 1;
    this.dqHead = 0;
    this.dqLen = 0;
    this.boxPos = 0;
    this.boxSum = this.L;
    this.ceilGain = dbToGain(this.ceilingDb);
    this.driveGain = 1;
    this.relCoef = 1 - Math.exp(-1 / ((this.releaseMs / 1000) * fs));
    this.reset();
  }

  get latency() {
    return this.L;
  }

  get reductionDb() {
    return 20 * Math.log10(Math.max(1e-6, this.g));
  }

  reset() {
    this.hl.fill(0);
    this.hr.fill(0);
    this.box.fill(1);
    this.dqHead = 0;
    this.dqLen = 0;
    this.n = 0;
    this.g = 1;
    this.boxPos = 0;
    this.boxSum = this.L;
  }

  set(p) {
    if (!p) return;
    this.ceilingDb = clamp(param(p, 'ceiling', this.ceilingDb), -24, 0);
    this.ceilGain = dbToGain(this.ceilingDb);
    this.driveDb = clamp(param(p, 'drive', this.driveDb), 0, 24);
    this.driveGain = dbToGain(this.driveDb);
    this.releaseMs = clamp(param(p, 'release', this.releaseMs), 20, 1000);
    this.relCoef = 1 - Math.exp(-1 / ((this.releaseMs / 1000) * this.fs));
    const nl = Math.max(1, Math.min(this.maxL, Math.round((clamp(param(p, 'lookahead', this.lookaheadMs), 0.5, 10) * this.fs) / 1000)));
    if (nl !== this.L) {
      this.L = nl;
      this.reset();
    }
    this.lookaheadMs = clamp(param(p, 'lookahead', this.lookaheadMs), 0.5, 10);
  }

  process(input, output) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const L = this.L;
    const mask = this.mask;
    const dqCap = this.dqCap;
    const dqIdx = this.dqIdx;
    const dqVal = this.dqVal;
    const box = this.box;
    const hl = this.hl;
    const hr = this.hr;
    const ceilG = this.ceilGain;
    const drive = this.driveGain;
    const rel = this.relCoef;
    let g = this.g;
    let dqHead = this.dqHead;
    let dqLen = this.dqLen;
    let boxPos = this.boxPos;
    let boxSum = this.boxSum;
    let nn = this.n;
    for (let i = 0; i < n; i++) {
      const xl = inL[i] * drive;
      const xr = inR[i] * drive;
      hl[nn & mask] = xl;
      hr[nn & mask] = xr;
      const a = Math.abs(xl) > Math.abs(xr) ? Math.abs(xl) : Math.abs(xr);
      const need = a > ceilG ? ceilG / a : 1;
      // Monotonic deque of the minimum needed gain over the last L+1 samples.
      while (dqLen > 0) {
        const tail = (dqHead + dqLen - 1) % dqCap;
        if (dqVal[tail] >= need) dqLen--;
        else break;
      }
      const ins = (dqHead + dqLen) % dqCap;
      dqIdx[ins] = nn;
      dqVal[ins] = need;
      dqLen++;
      while (dqLen > 0 && dqIdx[dqHead] < nn - L) {
        dqHead = (dqHead + 1) % dqCap;
        dqLen--;
      }
      const m = dqVal[dqHead];
      boxSum += m - box[boxPos];
      box[boxPos] = m;
      boxPos = (boxPos + 1) % L;
      const target = Math.min(1, boxSum / L);
      if (target < g) g = target;
      else g += (target - g) * rel;
      const o = nn - L;
      if (o >= 0) {
        outL[i] = hl[o & mask] * g;
        if (outR !== outL) outR[i] = hr[o & mask] * g;
      } else {
        outL[i] = 0;
        if (outR !== outL) outR[i] = 0;
      }
      nn++;
    }
    this.g = g;
    this.dqHead = dqHead;
    this.dqLen = dqLen;
    this.boxPos = boxPos;
    this.boxSum = boxSum;
    this.n = nn;
  }
}

// ---------------------------------------------------------------------------------------------------
// Bass Bloom — low-end shelf + harmonics
// ---------------------------------------------------------------------------------------------------

export class BassBloom {
  constructor(fs) {
    this.fs = fs;
    this.freq = 80;
    this.gain = 6;
    this.harmonics = 0.35;
    this.mix = 1;
    this.gainS = 6;
    this.harmS = 0.35;
    this.mixS = 1;
    this.started = false;
    this.lp = [];
    for (let c = 0; c < 2; c++) this.lp.push([new Biquad(), new Biquad()]);
    this.setFreq(80);
  }

  setFreq(f) {
    for (const ch of this.lp) {
      ch[0].setLowpass(this.fs, f, 0.70710678);
      ch[1].setLowpass(this.fs, f, 0.70710678);
    }
  }

  set(p) {
    if (!p) return;
    const f = clamp(param(p, 'freq', this.freq), 40, 200);
    if (Math.abs(f - this.freq) > 0.01) {
      this.freq = f;
      this.setFreq(f);
    }
    this.gain = clamp(param(p, 'gain', this.gain), 0, 18);
    this.harmonics = clamp(param(p, 'harmonics', this.harmonics), 0, 1);
    this.mix = clamp(param(p, 'mix', this.mix), 0, 1);
  }

  process(input, output) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output.length > 1 ? output[1] : outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const k = 1 - Math.exp(-n / (0.02 * this.fs));
    if (!this.started) {
      this.started = true;
      this.gainS = this.gain;
      this.harmS = this.harmonics;
      this.mixS = this.mix;
    }
    this.gainS += (this.gain - this.gainS) * k;
    this.harmS += (this.harmonics - this.harmS) * k;
    this.mixS += (this.mix - this.mixS) * k;
    const g = dbToGain(this.gainS);
    const harm = this.harmS;
    const mix = clamp(this.mixS, 0, 1);
    for (let c = 0; c < 2; c++) {
      const inp = c === 0 ? inL : inR;
      const out = c === 0 ? outL : outR;
      const f = this.lp[c];
      for (let i = 0; i < n; i++) {
        const x = inp[i];
        const low = f[1].process(f[0].process(x));
        const wet = x - low + low * g + Math.tanh(low * 5) * 0.5 * harm;
        out[i] = x + (wet - x) * mix;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Auto Pan — equal-power stereo auto-pan
// ---------------------------------------------------------------------------------------------------

export class AutoPan {
  constructor(fs) {
    this.fs = fs;
    this.rate = 0.5;
    this.depth = 0.8;
    this.shape = 0;
    this.rateS = 0.5;
    this.depthS = 0.8;
    this.started = false;
    this.phase = 0;
    this.time = 0;
  }

  set(p) {
    if (!p) return;
    this.rate = clamp(param(p, 'rate', this.rate), 0.05, 10);
    this.depth = clamp(param(p, 'depth', this.depth), 0, 1);
    this.shape = clamp(Math.round(param(p, 'shape', this.shape)), 0, 2);
  }

  process(input, output) {
    const n = output[0].length;
    const outL = output[0];
    const outR = output[1] || outL;
    const inL = input[0] || new Float32Array(n);
    const inR = input[1] || inL;
    const fs = this.fs;
    const k = 1 - Math.exp(-n / (0.02 * fs));
    if (!this.started) {
      this.started = true;
      this.rateS = this.rate;
      this.depthS = this.depth;
    }
    this.rateS += (this.rate - this.rateS) * k;
    this.depthS += (this.depth - this.depthS) * k;
    const rate = clamp(this.rateS, 0.01, 12);
    const depth = clamp(this.depthS, 0, 1);
    const shape = this.shape;
    let phase = this.phase;
    const inc = (TAU * rate) / fs;
    for (let i = 0; i < n; i++) {
      const l = inL[i];
      const r = inR[i];
      let w = Math.sin(phase);
      if (shape === 1) w = (2 / Math.PI) * Math.asin(Math.max(-1, Math.min(1, w)));
      else if (shape === 2) w = Math.tanh(4 * w);
      const pan = depth * w;
      const ang = ((pan + 1) * Math.PI) / 4;
      const gl = Math.cos(ang) * Math.SQRT2;
      const gr = Math.sin(ang) * Math.SQRT2;
      outL[i] = l * gl;
      if (outR !== outL) outR[i] = r * gr;
      phase += inc;
      if (phase > TAU) phase -= TAU;
    }
    this.phase = phase;
  }
}

// ---------------------------------------------------------------------------------------------------

/** Registry id → DSP class. Ids match MOA_PLUGINS in src/moaPlugins.ts. */
export const MOA_DSP_CLASSES = {
  tuneup: TuneUp,
  glue: MultibandGlue,
  stutter: StutterGate,
  thickener: Thickener,
  cloud: CloudReverb,
  echo: TempoEcho,
  chorus: WideChorus,
  limiter: MoaLimiter,
  bass: BassBloom,
  autopan: AutoPan,
};

export const MOA_DSP_IDS = Object.keys(MOA_DSP_CLASSES);

/** Build the DSP for a plugin id (null for an unknown one: the worklet then passes audio through). */
export function createMoaDsp(pluginId, fs, params) {
  const C = MOA_DSP_CLASSES[pluginId];
  if (!C) return null;
  const d = new C(fs);
  if (params) d.set(params);
  return d;
}
