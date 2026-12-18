// MonkeyMoa Plugin Suite — built-in effect catalog: metadata, parameter definitions, defaults and
// normalization. Pure (no Web Audio, no network) so the UI, migrations and tests can all share it.
// The DSP lives in audio/worklets/moa-dsp.js; the audio side is audio/moaPlugins.ts.
import type { MoaPluginSlot } from './types';
import { uid } from './music';

export interface MoaParamOption {
  value: number;
  label: string;
}

export interface MoaParamDef {
  id: string;
  label: string;
  min: number;
  max: number;
  default: number;
  /** Slider granularity; options replace the slider entirely. */
  step?: number;
  /** Slider moves logarithmically between min and max (frequencies, times). */
  log?: boolean;
  bipolar?: boolean;
  unit?: string;
  options?: MoaParamOption[];
  format?: (v: number) => string;
  hint?: string;
}

export interface MoaPluginDef {
  id: string;
  name: string;
  /** Short family label, e.g. "Pitch". */
  family: string;
  /** The famous effect this is modelled on (for discoverability). */
  inspiredBy: string;
  description: string;
  color: string;
  params: MoaParamDef[];
  /** Small print under the controls (e.g. AutoTune's monophonic limits). */
  note?: string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const dB = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const ms = (v: number) => `${Math.round(v)} ms`;
const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(2)} kHz` : `${Math.round(v)} Hz`);

const pctParam = (id: string, label: string, def: number, hint?: string): MoaParamDef => ({
  id,
  label,
  min: 0,
  max: 1,
  default: def,
  step: 0.01,
  format: pct,
  hint,
});

const mixParam = (def: number, label = 'Mix'): MoaParamDef => ({
  id: 'mix',
  label,
  min: 0,
  max: 1,
  default: def,
  step: 0.01,
  format: pct,
  hint: 'Dry → wet',
});

const KEY_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALE_NAMES = ['Chromatic', 'Major', 'Natural minor', 'Dorian', 'Mixolydian', 'Major pentatonic', 'Minor pentatonic', 'Blues'];
/** Beat lengths offered by the tempo-synced plugins (in quarter-note beats). */
const RATE_OPTIONS: MoaParamOption[] = [
  { value: 0.125, label: '1/32' },
  { value: 1 / 6, label: '1/16T' },
  { value: 0.25, label: '1/16' },
  { value: 1 / 3, label: '1/8T' },
  { value: 0.5, label: '1/8' },
  { value: 2 / 3, label: '1/4T' },
  { value: 0.75, label: '1/8.' },
  { value: 1, label: '1/4' },
  { value: 4 / 3, label: '1/4T (wide)' },
  { value: 1.5, label: '1/4.' },
  { value: 2, label: '1/2' },
];
const BEAT_RATE = (id: string, label: string, def: number): MoaParamDef => ({ id, label, min: 0.125, max: 2, default: def, options: RATE_OPTIONS });

export const STUTTER_PATTERN_NAMES = ['Trance Gate', 'Offbeat Gate', '8th Chop', 'Beat Repeat', 'Stutter Roll'];
export const ECHO_MODE_NAMES = ['Ping-pong', 'Stereo', 'Mono'];
export const PAN_SHAPE_NAMES = ['Sine', 'Triangle', 'Square'];

/**
 * The suite. Order matters for the add-plugin menu only; the chain plays the slots in the order
 * they were added to a track.
 */
export const MOA_PLUGINS: MoaPluginDef[] = [
  {
    id: 'tuneup',
    name: 'Tune Up',
    family: 'Pitch',
    inspiredBy: 'Auto-Tune',
    description:
      'Monophonic auto-tune: tracks the pitch of a single-note vocal or lead and pulls it to the nearest note of the chosen key and scale. Amount sets how far it corrects, Speed how quickly it retunes, Mix blends with the dry signal.',
    note: 'Monophonic only. Pitch is detected every few milliseconds and shifted by a granular delay shifter: about 50–100 ms behind the dry signal, formants are not preserved and chords or noisy sources are not detected. Use it on solo vocals or leads, not on polyphonic instruments.',
    color: '#f472b6',
    params: [
      { id: 'key', label: 'Key', min: 0, max: 11, default: 0, options: KEY_NAMES.map((label, value) => ({ value, label })) },
      { id: 'scale', label: 'Scale', min: 0, max: SCALE_NAMES.length - 1, default: 1, options: SCALE_NAMES.map((label, value) => ({ value, label })) },
      pctParam('amount', 'Amount', 0.85, 'How much of the way to the scale note'),
      { id: 'speed', label: 'Speed', min: 5, max: 200, default: 30, log: true, unit: 'ms', format: (v) => `${Math.round(v)} ms`, hint: 'Retune time (shorter = harder tuning)' },
      mixParam(1),
    ],
  },
  {
    id: 'glue',
    name: 'Multiband Glue',
    family: 'Dynamics',
    inspiredBy: 'OTT',
    description:
      'Three-band upward + downward compression: quiet detail below the threshold is lifted and peaks above it are squeezed, band by band (low / mid / high). Depth drives both directions, Upward favours the lifting half, Tone tilts the bands warm or bright.',
    color: '#34d399',
    params: [
      pctParam('depth', 'Depth', 0.6, 'Overall amount of upward + downward compression'),
      pctParam('upward', 'Upward', 0.5, 'How much quiet detail is lifted'),
      { id: 'release', label: 'Release', min: 20, max: 500, default: 120, log: true, format: ms },
      { id: 'tone', label: 'Tone', min: -1, max: 1, default: 0, step: 0.01, bipolar: true, format: (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`, hint: 'Warm (left) → bright (right)' },
      { id: 'output', label: 'Output', min: -12, max: 12, default: 0, step: 0.1, bipolar: true, format: dB },
      mixParam(1),
    ],
  },
  {
    id: 'stutter',
    name: 'Stutter Gate',
    family: 'Rhythm',
    inspiredBy: 'Gross Beat',
    description:
      'Tempo-locked rhythm gate and stutter: trance gates, offbeat pumps, chopped eighth notes, beat-repeating rolls. Every pattern is deterministic and follows the song tempo live and in exports.',
    color: '#fbbf24',
    params: [
      { id: 'pattern', label: 'Pattern', min: 0, max: STUTTER_PATTERN_NAMES.length - 1, default: 0, options: STUTTER_PATTERN_NAMES.map((label, value) => ({ value, label })) },
      BEAT_RATE('rate', 'Step', 0.25),
      pctParam('depth', 'Depth', 1, 'How deep the closed steps cut (100% = silence)'),
      mixParam(1),
    ],
  },
  {
    id: 'thickener',
    name: 'Thickener',
    family: 'Tone',
    inspiredBy: 'Soundgoodizer',
    description:
      'One-macro thickener: a soft-knee saturator and compressor add body and density, Colour tilts the balance from warm lows to bright air, and Mix blends the result with the untouched signal.',
    color: '#fb923c',
    params: [
      pctParam('amount', 'Amount', 0.55, 'Drive, compression and make-up together'),
      pctParam('color', 'Colour', 0.5, 'Warm lows ← → bright highs'),
      mixParam(1),
      { id: 'output', label: 'Output', min: -12, max: 12, default: 0, step: 0.1, bipolar: true, format: dB },
    ],
  },
  {
    id: 'cloud',
    name: 'Cloud Reverb',
    family: 'Space',
    inspiredBy: 'Super Massive',
    description:
      'An expansive algorithmic reverb: diffused feedback delay network with a long, smooth decay, damping, pre-delay and gentle modulation for a wide stereo cloud. Size and Decay make anything from a tight room to a shimmering hall.',
    color: '#60a5fa',
    params: [
      pctParam('size', 'Size', 0.65, 'Delay lengths: small room → huge hall'),
      { id: 'decay', label: 'Decay', min: 0.3, max: 12, default: 3.5, log: true, format: (v) => `${v.toFixed(2)} s`, hint: 'RT60 tail length' },
      pctParam('tone', 'Tone', 0.55, 'Damping: dark (left) → bright (right)'),
      { id: 'predelay', label: 'Pre-delay', min: 0, max: 120, default: 15, format: ms },
      pctParam('mod', 'Mod', 0.35, 'Slow modulation of the tail'),
      mixParam(0.3),
    ],
  },
  {
    id: 'echo',
    name: 'Tempo Echo',
    family: 'Space',
    inspiredBy: 'Fruity Delay',
    description:
      'Tempo-synced echo with note-value times, filtered feedback and three placements: classic ping-pong alternating left/right, independent stereo taps, or a centred mono repeat.',
    color: '#a78bfa',
    params: [
      BEAT_RATE('time', 'Time', 0.5),
      { id: 'feedback', label: 'Feedback', min: 0, max: 0.9, default: 0.4, step: 0.01, format: pct },
      pctParam('tone', 'Tone', 0.6, 'Dark (left) → bright (right) repeats'),
      { id: 'mode', label: 'Mode', min: 0, max: ECHO_MODE_NAMES.length - 1, default: 0, options: ECHO_MODE_NAMES.map((label, value) => ({ value, label })) },
      mixParam(0.3),
    ],
  },
  {
    id: 'chorus',
    name: 'Wide Chorus',
    family: 'Modulation',
    inspiredBy: 'Studio ensemble chorus',
    description:
      'Three modulated voices per side with offset LFO phases and a touch of feedback: the classic lush stereo chorus for widening pads, guitars and vocals without a dry/wet comb when Mix is fully wet.',
    color: '#22d3ee',
    params: [
      { id: 'rate', label: 'Rate', min: 0.05, max: 8, default: 0.6, log: true, format: (v) => `${v.toFixed(2)} Hz` },
      pctParam('depth', 'Depth', 0.5, 'Modulation depth'),
      { id: 'feedback', label: 'Feedback', min: 0, max: 0.6, default: 0.12, step: 0.01, format: pct },
      mixParam(0.5),
    ],
  },
  {
    id: 'limiter',
    name: 'Moa Limiter',
    family: 'Dynamics',
    inspiredBy: 'Peak limiter / maximizer',
    description:
      'Look-ahead peak limiter for taming a track: Drive pushes the signal into a transparent sliding gain ramp so peaks never pass the ceiling, Release sets how fast the gain recovers. The look-ahead latency is compensated in the mix.',
    note: 'Adds look-ahead latency (reported to the engine for delay compensation). Ceiling is a sample-peak limit, not a true-peak meter.',
    color: '#f87171',
    params: [
      { id: 'ceiling', label: 'Ceiling', min: -24, max: 0, default: -1, step: 0.1, format: (v) => `${v.toFixed(1)} dB` },
      { id: 'drive', label: 'Drive', min: 0, max: 24, default: 0, step: 0.1, format: (v) => `+${v.toFixed(1)} dB` },
      { id: 'release', label: 'Release', min: 20, max: 1000, default: 150, log: true, format: ms },
      { id: 'lookahead', label: 'Look-ahead', min: 0.5, max: 10, default: 3, step: 0.1, format: (v) => `${v.toFixed(1)} ms`, hint: 'Delay used to prepare the gain ramp (compensated)' },
    ],
  },
  {
    id: 'bass',
    name: 'Bass Bloom',
    family: 'Tone',
    inspiredBy: 'Bass enhancer / sub booster',
    description:
      'Low-end weight: an adjustable low-pass band is lifted and enriched with soft harmonics so the bass keeps its presence on small speakers, while the rest of the spectrum stays untouched.',
    color: '#e879f9',
    params: [
      { id: 'freq', label: 'Frequency', min: 40, max: 200, default: 80, log: true, format: hz },
      { id: 'gain', label: 'Gain', min: 0, max: 18, default: 6, step: 0.1, format: (v) => `+${v.toFixed(1)} dB` },
      pctParam('harmonics', 'Harmonics', 0.35, 'Saturated harmonics added to the boosted lows'),
      mixParam(1),
    ],
  },
  {
    id: 'autopan',
    name: 'Auto Pan',
    family: 'Modulation',
    inspiredBy: 'Auto-pan',
    description:
      'Automatic equal-power stereo panning: Rate sets the sweep speed, Depth how far to either side, Shape picks a sine, triangle or smoothed square movement. Fully wet — the stereo picture is the effect.',
    color: '#4ade80',
    params: [
      { id: 'rate', label: 'Rate', min: 0.05, max: 10, default: 0.5, log: true, format: (v) => `${v.toFixed(2)} Hz` },
      pctParam('depth', 'Depth', 0.8, 'How far to either side'),
      { id: 'shape', label: 'Shape', min: 0, max: PAN_SHAPE_NAMES.length - 1, default: 0, options: PAN_SHAPE_NAMES.map((label, value) => ({ value, label })) },
    ],
  },
];

export const MOA_PLUGIN_IDS = MOA_PLUGINS.map((p) => p.id);

export function moaPlugin(id: string): MoaPluginDef | undefined {
  return MOA_PLUGINS.find((p) => p.id === id);
}

/** Fresh parameter object with every default (a copy: callers may mutate it). */
export function defaultMoaParams(id: string): Record<string, number> {
  const def = moaPlugin(id);
  const out: Record<string, number> = {};
  if (def) for (const p of def.params) out[p.id] = p.default;
  return out;
}

/** Clamp one parameter into its definition (nearest option for selects, step for sliders). */
export function clampMoaParam(p: MoaParamDef, value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return p.default;
  if (p.options?.length) {
    let best = p.options[0].value;
    for (const o of p.options) if (Math.abs(o.value - value) < Math.abs(best - value)) best = o.value;
    return best;
  }
  const v = Math.min(p.max, Math.max(p.min, value));
  if (p.step) return +((Math.round(v / p.step) * p.step).toFixed(6));
  return v;
}

/** A new, enabled slot at the plugin's default settings. */
export function newMoaSlot(pluginId: string): MoaPluginSlot {
  if (!moaPlugin(pluginId)) throw new Error(`Unknown MonkeyMoa plugin: ${pluginId}`);
  return { id: uid('moa'), pluginId, on: true, params: defaultMoaParams(pluginId) };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/**
 * Fill in defaults for a slot from an older save, clamp every parameter, drop unknown parameters.
 * Unknown plugin ids are kept as-is so a project from a newer version doesn't lose its settings.
 */
export function normalizeMoaSlot(raw: unknown): MoaPluginSlot | null {
  if (!isObject(raw) || typeof raw.pluginId !== 'string' || !raw.pluginId) return null;
  const def = moaPlugin(raw.pluginId);
  const paramsIn = isObject(raw.params) ? raw.params : {};
  const params: Record<string, number> = {};
  if (def) {
    for (const p of def.params) {
      const v = num(paramsIn[p.id]);
      params[p.id] = clampMoaParam(p, v === undefined ? p.default : v);
    }
  } else {
    for (const [k, v] of Object.entries(paramsIn)) {
      const n = num(v);
      if (n !== undefined) params[k] = n;
    }
  }
  const id = typeof raw.id === 'string' && raw.id ? raw.id : '';
  return { id, pluginId: raw.pluginId, on: raw.on !== false, params };
}

/** Normalize a track's whole MonkeyMoa slot list (unique ids, defaults filled). */
export function normalizeMoaSlots(raw: unknown): MoaPluginSlot[] {
  if (!Array.isArray(raw)) return [];
  const out: MoaPluginSlot[] = [];
  const used = new Set<string>();
  for (const item of raw) {
    const s = normalizeMoaSlot(item);
    if (!s) continue;
    let id = s.id;
    if (!id || used.has(id)) {
      let n = out.length + 1;
      while (used.has(`moa_${n}`)) n++;
      id = `moa_${n}`;
    }
    used.add(id);
    out.push({ ...s, id });
  }
  return out;
}

/** The scale intervals (semitones from the key) that Tune Up knows. Kept in the same order as SCALE_NAMES. */
export const MOA_TUNE_SCALES: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 8, 10],
  [0, 2, 3, 5, 7, 9, 10],
  [0, 2, 4, 5, 7, 9, 10],
  [0, 2, 4, 7, 9],
  [0, 3, 5, 7, 10],
  [0, 3, 5, 6, 7, 10],
];

/** Sample latency a built-in plugin adds at the given sample rate (only the limiter has any). */
export function moaLatencySamples(pluginId: string, params: Record<string, number>, fs: number): number {
  if (pluginId !== 'limiter') return 0;
  const lookahead = typeof params.lookahead === 'number' && Number.isFinite(params.lookahead) ? params.lookahead : 3;
  return Math.max(1, Math.round((lookahead * fs) / 1000));
}
