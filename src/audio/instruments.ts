// Built-in sound library: synthesized instrument presets (no samples, so everything is redistributable)
// and the bundled sampled presets: FluidR3 (MIT; see factorySamples.generated.ts) and Meta Open Sound
// (CC0; see metaSamples.generated.ts). Synth factories only
// use Tone constructors, so they work both in the live context and inside Tone.Offline() for bouncing
// to WAV; factory sampled presets play through SampleInstrument from the preloaded bundled WAVs.
import * as Tone from 'tone';
import './toneFix';
import type { CustomInstrument, TrackKind } from '../types';
import { cutoffToHz } from '../music';
import { AudioTrackInput, SampleInstrument } from './sampler';
import { WamInstrument } from './wam';
import { NativeInstrument } from './native';
import { voiceOptions } from './synthParams';
import { FLUIDR3_PRESETS } from './factorySamples.generated';
import { META_PRESETS } from './metaSamples.generated';

export interface InstrumentPreset {
  id: string;
  name: string;
  kind: TrackKind;
  category: string;
  description: string;
  /** Default smart-control tone for the preset. */
  cutoff: number;
  /**
   * Built-in sampled instrument (bundled FluidR3 MIT WAVs): plays through SampleInstrument, but lives
   * here rather than in the project — its sample files ship with the app and are not saved per song.
   */
  factory?: CustomInstrument;
}

export const PRESETS: InstrumentPreset[] = [
  // Keys — synthesized
  { id: 'felt-piano', name: 'Felt Piano', kind: 'instrument', category: 'Keys', description: 'Soft, intimate piano', cutoff: 0.78 },
  { id: 'velvet-keys', name: 'Velvet Keys', kind: 'instrument', category: 'Keys', description: 'Vintage FM electric piano', cutoff: 0.85 },
  { id: 'retro-organ', name: 'Retro Organ', kind: 'instrument', category: 'Keys', description: 'Tonewheel organ', cutoff: 0.8 },
  { id: 'crystal-bells', name: 'Crystal Bells', kind: 'instrument', category: 'Keys', description: 'Shimmering FM bells', cutoff: 0.95 },
  { id: 'suitcase-ep', name: 'Suitcase EP', kind: 'instrument', category: 'Keys', description: 'Warm tine electric piano with a bell-like bark', cutoff: 0.84 },
  { id: 'dyno-tines', name: 'Dyno Tines', kind: 'instrument', category: 'Keys', description: 'Bright, glassy FM tine piano', cutoff: 0.9 },
  { id: 'wurly-bark', name: 'Wurli Bark', kind: 'instrument', category: 'Keys', description: 'Reedy electric piano with a growl', cutoff: 0.84 },
  { id: 'dx-keys', name: 'DX Keys', kind: 'instrument', category: 'Keys', description: 'Sparkling 80s digital FM keys', cutoff: 0.92 },
  { id: 'gospel-drawbar', name: 'Gospel Drawbar', kind: 'instrument', category: 'Keys', description: 'Full drawbar organ with a percussive click', cutoff: 0.82 },
  { id: 'glass-celeste', name: 'Glass Celeste', kind: 'instrument', category: 'Keys', description: 'Glassy celesta with a long bell-like decay', cutoff: 0.94 },
  { id: 'music-box', name: 'Music Box', kind: 'instrument', category: 'Keys', description: 'Delicate plucked tine music box', cutoff: 0.9 },
  { id: 'funk-clav', name: 'Funk Clav', kind: 'instrument', category: 'Keys', description: 'Snappy clavinet with a resonant pluck', cutoff: 0.86 },

  // Synth
  { id: 'neon-lead', name: 'Neon Lead', kind: 'instrument', category: 'Synth', description: 'Analog sawtooth lead', cutoff: 0.82 },
  { id: 'pluck', name: 'Glass Pluck', kind: 'instrument', category: 'Synth', description: 'Bright pluck', cutoff: 0.9 },
  { id: 'chip', name: '8-Bit Hero', kind: 'instrument', category: 'Synth', description: 'Retro console square wave', cutoff: 0.9 },
  { id: 'supersaw-wide', name: 'Super Saw', kind: 'instrument', category: 'Synth', description: 'Seven-voice supersaw for wide hooks', cutoff: 0.82 },
  { id: 'warm-poly', name: 'Warm Poly', kind: 'instrument', category: 'Synth', description: 'Lush analog poly with a soft attack', cutoff: 0.78 },
  { id: 'fm-pluck', name: 'FM Pluck', kind: 'instrument', category: 'Synth', description: 'Bright metallic FM pluck for chord hooks', cutoff: 0.9 },
  { id: 'sync-lead', name: 'Sync Lead', kind: 'instrument', category: 'Synth', description: 'Cutting resonant synth lead', cutoff: 0.82 },
  { id: 'vox-lead', name: 'Vox Lead', kind: 'instrument', category: 'Synth', description: 'Breathy vocal-style lead', cutoff: 0.84 },
  { id: 'arp-pluck', name: 'Arp Pluck', kind: 'instrument', category: 'Synth', description: 'Tight squelchy pluck for arpeggios', cutoff: 0.88 },

  // Bass
  { id: 'sub-bass', name: 'Sub Bass', kind: 'instrument', category: 'Bass', description: 'Deep, round bass', cutoff: 0.55 },
  { id: 'acid-bass', name: 'Acid Line', kind: 'instrument', category: 'Bass', description: 'Resonant 303-style bass', cutoff: 0.7 },
  { id: 'finger-bass', name: 'Finger Bass', kind: 'instrument', category: 'Bass', description: 'Fingered electric bass', cutoff: 0.6 },
  { id: 'reese-bass', name: 'Reese Bass', kind: 'instrument', category: 'Bass', description: 'Wide detuned reese bass with a growl', cutoff: 0.6 },
  { id: 'moog-bass', name: 'Mini Bass', kind: 'instrument', category: 'Bass', description: 'Round analog bass with a woody filter', cutoff: 0.58 },
  { id: 'rubber-bass', name: 'Rubber Bass', kind: 'instrument', category: 'Bass', description: 'Bouncy resonant funk bass', cutoff: 0.68 },
  { id: 'slap-bass', name: 'Slap Bass', kind: 'instrument', category: 'Bass', description: 'Bright slap-style bass with a quick pop', cutoff: 0.72 },
  { id: 'fretless-soul', name: 'Fretless Soul', kind: 'instrument', category: 'Bass', description: 'Singing fretless bass with a soft swell', cutoff: 0.62 },
  { id: 'sub-growl', name: 'Sub Growl', kind: 'instrument', category: 'Bass', description: 'Deep sub bass with a gritty saw edge', cutoff: 0.52 },

  // Pads & Strings
  { id: 'aurora-pad', name: 'Aurora Pad', kind: 'instrument', category: 'Pads & Strings', description: 'Wide, evolving pad', cutoff: 0.62 },
  { id: 'silk-strings', name: 'Silk Strings', kind: 'instrument', category: 'Pads & Strings', description: 'Synth string ensemble', cutoff: 0.68 },
  { id: 'nebula-pad', name: 'Nebula Pad', kind: 'instrument', category: 'Pads & Strings', description: 'Slow-blooming supersaw pad with a long tail', cutoff: 0.62 },
  { id: 'aether-choir', name: 'Aether Choir', kind: 'instrument', category: 'Pads & Strings', description: 'Airy vocal-style choir pad', cutoff: 0.72 },
  { id: 'hollow-strings', name: 'Hollow Strings', kind: 'instrument', category: 'Pads & Strings', description: 'Mellow bowed string ensemble pad', cutoff: 0.7 },
  { id: 'tape-strings', name: 'Tape Strings', kind: 'instrument', category: 'Pads & Strings', description: 'Warm, slightly drifting analog strings', cutoff: 0.68 },
  { id: 'drift-pad', name: 'Drift Pad', kind: 'instrument', category: 'Pads & Strings', description: 'Floating detuned triangle pad for ambient beds', cutoff: 0.65 },
  { id: 'shimmer-pad', name: 'Shimmer Pad', kind: 'instrument', category: 'Pads & Strings', description: 'Glassy slow-attack FM shimmer pad', cutoff: 0.75 },

  // Guitars
  { id: 'clean-electric', name: 'Clean Electric', kind: 'instrument', category: 'Guitars', description: 'Sparkling clean electric guitar', cutoff: 0.86 },
  { id: 'muted-funk', name: 'Muted Funk', kind: 'instrument', category: 'Guitars', description: 'Tight wah-muted rhythm guitar', cutoff: 0.82 },

  // Brass & Winds
  { id: 'analog-brass', name: 'Analog Brass', kind: 'instrument', category: 'Brass & Winds', description: 'Bold analog brass with a filter swell', cutoff: 0.8 },
  { id: 'fanfare-brass', name: 'Fanfare Brass', kind: 'instrument', category: 'Brass & Winds', description: 'Wide cinematic brass chords', cutoff: 0.82 },
  { id: 'soft-horn', name: 'Soft Horn', kind: 'instrument', category: 'Brass & Winds', description: 'Mellow horn with a gentle swell', cutoff: 0.72 },
  { id: 'muted-trumpet', name: 'Muted Trumpet', kind: 'instrument', category: 'Brass & Winds', description: 'Nasal muted brass with a sharp bite', cutoff: 0.84 },
  { id: 'reed-tenor', name: 'Reed Tenor', kind: 'instrument', category: 'Brass & Winds', description: 'Breathy reed lead for jazz and soul', cutoff: 0.78 },
  { id: 'woodwind-solo', name: 'Woodwind Solo', kind: 'instrument', category: 'Brass & Winds', description: 'Hollow, woody clarinet-style solo', cutoff: 0.8 },

  // Drums
  { id: 'kit-studio', name: 'Studio Kit', kind: 'drums', category: 'Drums', description: 'Tight, punchy pop kit', cutoff: 1 },
  { id: 'kit-808', name: 'Trap 808', kind: 'drums', category: 'Drums', description: 'Drum machine with long kick', cutoff: 1 },
  { id: 'kit-lofi', name: 'Dusty Lo-Fi', kind: 'drums', category: 'Drums', description: 'Dusty, saturated kit', cutoff: 0.72 },
  { id: 'kit-neon', name: 'Neon Electro', kind: 'drums', category: 'Drums', description: 'Bright electro kit with a short punchy kick', cutoff: 1 },

  // Factory sampled instruments from FluidR3_GM.sf2 (MIT): 18 presets over Keys, Guitars, Bass, Pads & Strings, Brass & Winds.
  ...FLUIDR3_PRESETS,

  // Recorded Meta Open Sound instruments (CC0 1.0): upright piano, nylon and steel acoustic guitars,
  // every 2 semitones with two velocity layers per note (see scripts/build-meta-samples.ts).
  ...META_PRESETS,
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id);
export const AUDIO_INPUT = 'audio-input';
export const defaultPreset = (kind: TrackKind) => (kind === 'drums' ? 'kit-studio' : kind === 'audio' || kind === 'bus' ? AUDIO_INPUT : 'felt-piano');

// Imported instruments live in the project; the store keeps this registry in sync.
const customs = new Map<string, CustomInstrument>();
export function setCustomInstruments(list: CustomInstrument[] = []) {
  customs.clear();
  list.forEach((c) => customs.set(c.id, c));
}
export const customById = (id: string) => customs.get(id);
export const customInstruments = () => [...customs.values()];

export interface InstrumentInfo extends InstrumentPreset {
  custom?: CustomInstrument;
}

/** Any instrument id: built-in preset, imported instrument, or the audio-track input. */
export function findInstrument(id: string): InstrumentInfo | undefined {
  const preset = presetById(id);
  if (preset) return preset;
  const c = customs.get(id);
  if (c) return { id: c.id, name: c.name, kind: c.kind, category: c.source === 'wam' || c.source === 'native' ? 'Plugins' : 'Imported', description: c.source === 'soundfont' ? 'SoundFont' : c.source === 'wam' ? 'WAM plugin' : c.source === 'native' ? `${(c.format ?? 'native').toUpperCase()} plugin` : 'Sampler', cutoff: 1, custom: c };
  if (id === AUDIO_INPUT) return { id, name: 'Audio', kind: 'audio', category: 'Audio', description: 'Audio track', cutoff: 1 };
  return undefined;
}

export interface Instrument {
  output: Tone.ToneAudioNode;
  /** duration in seconds */
  trigger(pitch: number, duration: number, time: number, velocity: number): void;
  noteOn(pitch: number, velocity: number, time?: number): void;
  noteOff(pitch: number, time?: number): void;
  /** Optional time schedules the change (automation); otherwise it applies now. */
  setCutoff(v: number, time?: number): void;
  releaseAll(): void;
  dispose(): void;
  /** Synth parameters (G5), for the presets that have them. */
  setParams?(params?: Record<string, number>): void;
}

const midiHz = (p: number) => Tone.Frequency(p, 'midi').toFrequency();

// ---------- Melodic ----------

/** A melodic preset as data: which Tone synth plays it and with what options (G5: its parameters come from here). */
export interface VoiceDef {
  synth: 'synth' | 'mono' | 'fm';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  options: Record<string, any>;
}

export const VOICES: Record<string, VoiceDef> = {
  'felt-piano': {
    synth: 'synth',
    options: {
      oscillator: { type: 'custom', partials: [1, 0.42, 0.24, 0.12, 0.07, 0.04, 0.02] },
      envelope: { attack: 0.004, decay: 2.4, sustain: 0.02, release: 1.1 },
      volume: -9,
    },
  },
  'velvet-keys': {
    synth: 'fm',
    options: {
      harmonicity: 2,
      modulationIndex: 3.2,
      oscillator: { type: 'sine' },
      modulation: { type: 'sine' },
      envelope: { attack: 0.002, decay: 1.6, sustain: 0.18, release: 1.3 },
      modulationEnvelope: { attack: 0.002, decay: 0.45, sustain: 0.12, release: 0.8 },
      volume: -11,
    },
  },
  'retro-organ': {
    synth: 'synth',
    options: {
      oscillator: { type: 'custom', partials: [1, 0.8, 0.55, 0, 0.42, 0, 0, 0.3] },
      envelope: { attack: 0.012, decay: 0.1, sustain: 0.92, release: 0.12 },
      volume: -16,
    },
  },
  'crystal-bells': {
    synth: 'fm',
    options: {
      harmonicity: 5.07,
      modulationIndex: 9,
      envelope: { attack: 0.001, decay: 2.2, sustain: 0, release: 2.2 },
      modulationEnvelope: { attack: 0.001, decay: 0.9, sustain: 0, release: 0.9 },
      volume: -15,
    },
  },
  'neon-lead': {
    synth: 'mono',
    options: {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 2, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.006, decay: 0.2, sustain: 0.75, release: 0.28 },
      filterEnvelope: { attack: 0.008, decay: 0.35, sustain: 0.45, release: 0.4, baseFrequency: 500, octaves: 3.4 },
      volume: -15,
    },
  },
  pluck: {
    synth: 'synth',
    options: {
      oscillator: { type: 'fattriangle', count: 2, spread: 18 },
      envelope: { attack: 0.001, decay: 0.32, sustain: 0, release: 0.35 },
      volume: -9,
    },
  },
  chip: {
    synth: 'synth',
    options: {
      oscillator: { type: 'pulse', width: 0.3 } as any,
      envelope: { attack: 0.001, decay: 0.08, sustain: 0.55, release: 0.04 },
      volume: -20,
    },
  },
  'sub-bass': {
    synth: 'mono',
    options: {
      oscillator: { type: 'triangle' },
      filter: { Q: 0.7, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.004, decay: 0.3, sustain: 0.85, release: 0.18 },
      filterEnvelope: { attack: 0.002, decay: 0.2, sustain: 0.6, release: 0.2, baseFrequency: 180, octaves: 2.2 },
      volume: -5,
    },
  },
  'acid-bass': {
    synth: 'mono',
    options: {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 9, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.002, decay: 0.25, sustain: 0.4, release: 0.08 },
      filterEnvelope: { attack: 0.002, decay: 0.22, sustain: 0.08, release: 0.1, baseFrequency: 160, octaves: 4.2 },
      volume: -15,
    },
  },
  'finger-bass': {
    synth: 'mono',
    options: {
      oscillator: { type: 'custom', partials: [1, 0.6, 0.3, 0.18, 0.1] } as any,
      filter: { Q: 1.2, type: 'lowpass', rolloff: -12 },
      envelope: { attack: 0.003, decay: 0.9, sustain: 0.25, release: 0.15 },
      filterEnvelope: { attack: 0.002, decay: 0.25, sustain: 0.2, release: 0.2, baseFrequency: 220, octaves: 2.6 },
      volume: -6,
    },
  },
  'aurora-pad': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 32 },
      envelope: { attack: 0.9, decay: 0.6, sustain: 0.85, release: 2.6 },
      volume: -19,
    },
  },
  'silk-strings': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fatsawtooth', count: 4, spread: 22 },
      envelope: { attack: 0.32, decay: 0.3, sustain: 0.9, release: 1.2 },
      volume: -19,
    },
  },

  // ---- Keys ----
  'suitcase-ep': {
    synth: 'fm',
    options: {
      harmonicity: 1,
      modulationIndex: 3.4,
      oscillator: { type: 'sine' },
      modulation: { type: 'triangle' },
      envelope: { attack: 0.002, decay: 1.8, sustain: 0.28, release: 1.4 },
      modulationEnvelope: { attack: 0.001, decay: 0.45, sustain: 0.08, release: 0.6 },
      volume: -12,
    },
  },
  'dyno-tines': {
    synth: 'fm',
    options: {
      harmonicity: 3.5,
      modulationIndex: 4.8,
      oscillator: { type: 'sine' },
      modulation: { type: 'sine' },
      envelope: { attack: 0.001, decay: 2.2, sustain: 0.12, release: 1.6 },
      modulationEnvelope: { attack: 0.001, decay: 0.12, sustain: 0.01, release: 0.3 },
      volume: -13,
    },
  },
  'wurly-bark': {
    synth: 'fm',
    options: {
      harmonicity: 2.01,
      modulationIndex: 5.2,
      oscillator: { type: 'sine' },
      modulation: { type: 'square' },
      envelope: { attack: 0.003, decay: 1.3, sustain: 0.24, release: 0.8 },
      modulationEnvelope: { attack: 0.002, decay: 0.3, sustain: 0.14, release: 0.3 },
      volume: -12,
    },
  },
  'dx-keys': {
    synth: 'fm',
    options: {
      harmonicity: 2,
      modulationIndex: 6.5,
      oscillator: { type: 'sine' },
      modulation: { type: 'sine' },
      envelope: { attack: 0.001, decay: 1.5, sustain: 0.18, release: 1.2 },
      modulationEnvelope: { attack: 0.001, decay: 0.35, sustain: 0.04, release: 0.4 },
      volume: -12,
    },
  },
  'gospel-drawbar': {
    synth: 'synth',
    options: {
      oscillator: { type: 'custom', partials: [1, 0.9, 0.62, 0.38, 0.34, 0.18, 0.13, 0.22] },
      envelope: { attack: 0.003, decay: 0.04, sustain: 0.96, release: 0.15 },
      volume: -18,
    },
  },
  'glass-celeste': {
    synth: 'fm',
    options: {
      harmonicity: 7,
      modulationIndex: 2.2,
      oscillator: { type: 'sine' },
      modulation: { type: 'sine' },
      envelope: { attack: 0.001, decay: 2.8, sustain: 0.02, release: 2.6 },
      modulationEnvelope: { attack: 0.001, decay: 1.2, sustain: 0.02, release: 1.4 },
      volume: -14,
    },
  },
  'music-box': {
    synth: 'fm',
    options: {
      harmonicity: 8,
      modulationIndex: 2.8,
      oscillator: { type: 'sine' },
      modulation: { type: 'triangle' },
      envelope: { attack: 0.001, decay: 0.7, sustain: 0, release: 1.1 },
      modulationEnvelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.2 },
      volume: -17,
    },
  },
  'funk-clav': {
    synth: 'mono',
    options: {
      oscillator: { type: 'custom', partials: [1, 0.42, 0.86, 0.35, 0.62, 0.26, 0.42, 0.18, 0.24] },
      filter: { Q: 2.5, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.001, decay: 0.35, sustain: 0.12, release: 0.16 },
      filterEnvelope: { attack: 0.001, decay: 0.18, sustain: 0.08, release: 0.15, baseFrequency: 700, octaves: 3.6 },
      volume: -15,
    },
  },

  // ---- Synth ----
  'supersaw-wide': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fatsawtooth', count: 7, spread: 52 },
      envelope: { attack: 0.012, decay: 0.45, sustain: 0.86, release: 0.8 },
      volume: -22,
    },
  },
  'warm-poly': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fatsawtooth', count: 4, spread: 28 },
      envelope: { attack: 0.08, decay: 0.7, sustain: 0.72, release: 1.1 },
      volume: -19,
    },
  },
  'fm-pluck': {
    synth: 'fm',
    options: {
      harmonicity: 2,
      modulationIndex: 5,
      oscillator: { type: 'triangle' },
      modulation: { type: 'sine' },
      envelope: { attack: 0.001, decay: 0.5, sustain: 0.05, release: 0.45 },
      modulationEnvelope: { attack: 0.001, decay: 0.18, sustain: 0.02, release: 0.2 },
      volume: -13,
    },
  },
  'sync-lead': {
    synth: 'mono',
    options: {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 3.6, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.006, decay: 0.2, sustain: 0.72, release: 0.25 },
      filterEnvelope: { attack: 0.012, decay: 0.32, sustain: 0.22, release: 0.3, baseFrequency: 520, octaves: 3.8 },
      volume: -14,
    },
  },
  'vox-lead': {
    synth: 'fm',
    options: {
      harmonicity: 1.5,
      modulationIndex: 2.4,
      oscillator: { type: 'sine' },
      modulation: { type: 'triangle' },
      envelope: { attack: 0.05, decay: 0.22, sustain: 0.86, release: 0.5 },
      modulationEnvelope: { attack: 0.05, decay: 0.4, sustain: 0.24, release: 0.4 },
      volume: -12,
    },
  },
  'arp-pluck': {
    synth: 'mono',
    options: {
      oscillator: { type: 'square' },
      filter: { Q: 4.2, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.002, decay: 0.16, sustain: 0.08, release: 0.15 },
      filterEnvelope: { attack: 0.002, decay: 0.14, sustain: 0, release: 0.16, baseFrequency: 900, octaves: 4 },
      volume: -15,
    },
  },

  // ---- Bass ----
  'reese-bass': {
    synth: 'mono',
    options: {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 28 },
      filter: { Q: 2, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.012, decay: 0.45, sustain: 0.84, release: 0.35 },
      filterEnvelope: { attack: 0.01, decay: 0.5, sustain: 0.55, release: 0.35, baseFrequency: 190, octaves: 2.6 },
      volume: -13,
    },
  },
  'moog-bass': {
    synth: 'mono',
    options: {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 2.6, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.004, decay: 0.5, sustain: 0.55, release: 0.22 },
      filterEnvelope: { attack: 0.003, decay: 0.28, sustain: 0.22, release: 0.2, baseFrequency: 200, octaves: 2.8 },
      volume: -9,
    },
  },
  'rubber-bass': {
    synth: 'mono',
    options: {
      oscillator: { type: 'square' },
      filter: { Q: 5.5, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.003, decay: 0.35, sustain: 0.6, release: 0.18 },
      filterEnvelope: { attack: 0.003, decay: 0.3, sustain: 0.12, release: 0.2, baseFrequency: 170, octaves: 3.4 },
      volume: -12,
    },
  },
  'slap-bass': {
    synth: 'mono',
    options: {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 2.2, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.002, decay: 0.55, sustain: 0.2, release: 0.18 },
      filterEnvelope: { attack: 0.002, decay: 0.16, sustain: 0.06, release: 0.14, baseFrequency: 300, octaves: 4.4 },
      volume: -11,
    },
  },
  'fretless-soul': {
    synth: 'mono',
    options: {
      oscillator: { type: 'triangle' },
      filter: { Q: 3, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.025, decay: 0.55, sustain: 0.78, release: 0.35 },
      filterEnvelope: { attack: 0.06, decay: 0.5, sustain: 0.5, release: 0.3, baseFrequency: 240, octaves: 2 },
      volume: -9,
    },
  },
  'sub-growl': {
    synth: 'mono',
    options: {
      oscillator: { type: 'fatsawtooth', count: 2, spread: 10 },
      filter: { Q: 1.2, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.006, decay: 0.5, sustain: 0.78, release: 0.3 },
      filterEnvelope: { attack: 0.004, decay: 0.3, sustain: 0.35, release: 0.25, baseFrequency: 110, octaves: 2.5 },
      volume: -8,
    },
  },

  // ---- Pads & Strings ----
  'nebula-pad': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fatsawtooth', count: 6, spread: 55 },
      envelope: { attack: 1.3, decay: 1.5, sustain: 0.82, release: 3.2 },
      volume: -23,
    },
  },
  'aether-choir': {
    synth: 'fm',
    options: {
      harmonicity: 1.5,
      modulationIndex: 1.7,
      oscillator: { type: 'sine' },
      modulation: { type: 'triangle' },
      envelope: { attack: 0.5, decay: 1.2, sustain: 0.86, release: 2 },
      modulationEnvelope: { attack: 0.5, decay: 1, sustain: 0.5, release: 1.5 },
      volume: -17,
    },
  },
  'hollow-strings': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fatsawtooth', count: 5, spread: 18 },
      envelope: { attack: 0.42, decay: 0.8, sustain: 0.84, release: 1.6 },
      volume: -21,
    },
  },
  'tape-strings': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fatsawtooth', count: 5, spread: 13 },
      envelope: { attack: 0.22, decay: 0.5, sustain: 0.9, release: 1.2 },
      volume: -21,
    },
  },
  'drift-pad': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fattriangle', count: 6, spread: 65 },
      envelope: { attack: 1.15, decay: 1.4, sustain: 0.78, release: 3.2 },
      volume: -19,
    },
  },
  'shimmer-pad': {
    synth: 'fm',
    options: {
      harmonicity: 2,
      modulationIndex: 1.25,
      oscillator: { type: 'sine' },
      modulation: { type: 'sine' },
      envelope: { attack: 0.9, decay: 1.4, sustain: 0.86, release: 2.8 },
      modulationEnvelope: { attack: 1.2, decay: 1.2, sustain: 0.45, release: 2 },
      volume: -16,
    },
  },

  // ---- Guitars ----
  'clean-electric': {
    synth: 'mono',
    options: {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 1.6, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.003, decay: 1.5, sustain: 0.18, release: 0.4 },
      filterEnvelope: { attack: 0.003, decay: 0.4, sustain: 0.2, release: 0.35, baseFrequency: 750, octaves: 2.6 },
      volume: -14,
    },
  },
  'muted-funk': {
    synth: 'mono',
    options: {
      oscillator: { type: 'custom', partials: [1, 0.45, 0.2, 0.1, 0.06] },
      filter: { Q: 2.8, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.002, decay: 0.3, sustain: 0.05, release: 0.14 },
      filterEnvelope: { attack: 0.002, decay: 0.16, sustain: 0.08, release: 0.14, baseFrequency: 420, octaves: 3 },
      volume: -11,
    },
  },

  // ---- Brass & Winds ----
  'analog-brass': {
    synth: 'mono',
    options: {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 1.4, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.045, decay: 0.5, sustain: 0.82, release: 0.32 },
      filterEnvelope: { attack: 0.085, decay: 0.4, sustain: 0.55, release: 0.3, baseFrequency: 280, octaves: 2.6 },
      volume: -13,
    },
  },
  'fanfare-brass': {
    synth: 'synth',
    options: {
      oscillator: { type: 'fatsawtooth', count: 4, spread: 16 },
      envelope: { attack: 0.03, decay: 0.55, sustain: 0.72, release: 0.4 },
      volume: -17,
    },
  },
  'soft-horn': {
    synth: 'mono',
    options: {
      oscillator: { type: 'fatsawtooth', count: 2, spread: 8 },
      filter: { Q: 0.8, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.11, decay: 0.45, sustain: 0.86, release: 0.3 },
      filterEnvelope: { attack: 0.16, decay: 0.45, sustain: 0.62, release: 0.3, baseFrequency: 230, octaves: 1.8 },
      volume: -13,
    },
  },
  'muted-trumpet': {
    synth: 'mono',
    options: {
      oscillator: { type: 'sawtooth' },
      filter: { Q: 3.8, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.025, decay: 0.3, sustain: 0.74, release: 0.22 },
      filterEnvelope: { attack: 0.03, decay: 0.22, sustain: 0.4, release: 0.22, baseFrequency: 520, octaves: 2.4 },
      volume: -15,
    },
  },
  'reed-tenor': {
    synth: 'mono',
    options: {
      oscillator: { type: 'custom', partials: [1, 0.05, 0.55, 0.1, 0.34, 0.08, 0.22, 0.05, 0.12] },
      filter: { Q: 1.8, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.03, decay: 0.35, sustain: 0.8, release: 0.26 },
      filterEnvelope: { attack: 0.035, decay: 0.3, sustain: 0.5, release: 0.24, baseFrequency: 380, octaves: 2.2 },
      volume: -14,
    },
  },
  'woodwind-solo': {
    synth: 'mono',
    options: {
      oscillator: { type: 'custom', partials: [1, 0.02, 0.42, 0.04, 0.22, 0.03, 0.12, 0.02, 0.06] },
      filter: { Q: 1.2, type: 'lowpass', rolloff: -24 },
      envelope: { attack: 0.055, decay: 0.5, sustain: 0.86, release: 0.28 },
      filterEnvelope: { attack: 0.06, decay: 0.4, sustain: 0.55, release: 0.28, baseFrequency: 330, octaves: 2 },
      volume: -15,
    },
  },
};

const SYNTHS = { synth: Tone.Synth, mono: Tone.MonoSynth, fm: Tone.FMSynth } as const;

class MelodicInstrument implements Instrument {
  output: Tone.Filter;
  private synth: Tone.PolySynth;
  /** The voice filter of presets that have none of their own (G5 cutoff and resonance). */
  private voiceFilter: Tone.Filter;
  private params = '';

  constructor(private presetId: string, params?: Record<string, number>) {
    const v = voiceOptions(presetId, params);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.synth = new Tone.PolySynth(SYNTHS[v.synth] as any, v.options);
    this.synth.maxPolyphony = 24;
    this.voiceFilter = new Tone.Filter({ type: 'lowpass', frequency: this.belowNyquist(v.filter.frequency), Q: v.filter.Q, rolloff: -12 });
    this.output = new Tone.Filter({ type: 'lowpass', frequency: this.belowNyquist(16000), rolloff: -12, Q: 0.5 });
    this.synth.connect(this.voiceFilter);
    this.voiceFilter.connect(this.output);
    this.params = JSON.stringify(params ?? {});
  }
  /** A filter at or above Nyquist misbehaves (lower sample rates, e.g. the sound-alike search's 22 kHz renders). */
  private belowNyquist(hz: number) {
    return Math.min(hz, Tone.getContext().sampleRate * 0.45);
  }
  /** New parameters, live (G5): the voices and the filter change without rebuilding the instrument. */
  setParams(params: Record<string, number> = {}) {
    const key = JSON.stringify(params);
    if (key === this.params) return;
    this.params = key;
    const v = voiceOptions(this.presetId, params);
    this.synth.set(v.options);
    this.voiceFilter.frequency.rampTo(this.belowNyquist(v.filter.frequency), 0.03);
    this.voiceFilter.Q.rampTo(v.filter.Q, 0.03);
  }
  trigger(pitch: number, duration: number, time: number, velocity: number) {
    this.synth.triggerAttackRelease(midiHz(pitch), Math.max(0.02, duration), time, velocity);
  }
  // Played live (no time): now, not Tone's now() — that is 100 ms ahead (its lookAhead), and every key of
  // a MIDI keyboard sounded that much late (issue #6).
  noteOn(pitch: number, velocity: number, time?: number) {
    this.synth.triggerAttack(midiHz(pitch), time ?? Tone.immediate(), velocity);
  }
  noteOff(pitch: number, time?: number) {
    this.synth.triggerRelease(midiHz(pitch), time ?? Tone.immediate());
  }
  setCutoff(v: number, time?: number) {
    this.output.frequency.rampTo(this.belowNyquist(cutoffToHz(v)), 0.05, time);
  }
  releaseAll() {
    this.synth.releaseAll();
  }
  dispose() {
    this.synth.dispose();
    this.voiceFilter.dispose();
    this.output.dispose();
  }
}

// ---------- Drums ----------

type Hit = (time: number, velocity: number) => void;

interface KitVoices {
  hits: Map<number, Hit>;
  nodes: Tone.ToneAudioNode[];
}

function buildKit(variant: string, out: Tone.ToneAudioNode): KitVoices {
  const nodes: Tone.ToneAudioNode[] = [];
  const hits = new Map<number, Hit>();
  const keep = <T extends Tone.ToneAudioNode>(n: T) => (nodes.push(n), n);
  const is808 = variant === 'kit-808';
  const isNeon = variant === 'kit-neon';

  // Kick
  const kick = keep(
    new Tone.MembraneSynth({
      pitchDecay: is808 ? 0.09 : isNeon ? 0.05 : 0.035,
      octaves: is808 ? 4.5 : isNeon ? 6 : 7,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.001, decay: is808 ? 1.4 : isNeon ? 0.7 : 0.42, sustain: 0, release: 0.1 },
      volume: is808 ? -2 : -3,
    }).connect(out),
  );
  hits.set(36, (t, v) => kick.triggerAttackRelease(is808 ? 'F1' : 'C1', is808 ? 1.2 : isNeon ? 0.65 : 0.4, t, v));

  // Snare = noise + body
  const snHp = keep(new Tone.Filter({ type: 'highpass', frequency: is808 ? 1800 : isNeon ? 1600 : 1100 }).connect(out));
  const snNoise = keep(
    new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: is808 ? 0.16 : isNeon ? 0.24 : 0.2, sustain: 0 }, volume: isNeon ? -10 : -9 }).connect(snHp),
  );
  const snBody = keep(
    new Tone.MembraneSynth({ pitchDecay: 0.02, octaves: 2, envelope: { attack: 0.001, decay: 0.12, sustain: 0 }, volume: -10 }).connect(out),
  );
  hits.set(38, (t, v) => {
    snNoise.triggerAttackRelease(0.2, t, v);
    snBody.triggerAttackRelease('A2', 0.1, t, v);
  });

  // Clap
  const clBp = keep(new Tone.Filter({ type: 'bandpass', frequency: isNeon ? 1200 : 1400, Q: isNeon ? 0.9 : 1.1 }).connect(out));
  const clap = keep(
    new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.003, decay: isNeon ? 0.22 : 0.18, sustain: 0 }, volume: isNeon ? -4 : -3 }).connect(clBp),
  );
  hits.set(39, (t, v) => clap.triggerAttackRelease(0.16, t, v));

  // Rim
  const rim = keep(
    new Tone.MembraneSynth({ pitchDecay: 0.005, octaves: 1.5, envelope: { attack: 0.001, decay: 0.05, sustain: 0 }, volume: -10 }).connect(out),
  );
  hits.set(37, (t, v) => rim.triggerAttackRelease('E5', 0.04, t, v));

  // Hats
  const hatHp = keep(new Tone.Filter({ type: 'highpass', frequency: is808 ? 8000 : isNeon ? 9000 : 7000 }).connect(out));
  const chh = keep(
    new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: isNeon ? 0.03 : 0.045, sustain: 0 }, volume: -12 }).connect(hatHp),
  );
  const ohh = keep(
    new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.002, decay: isNeon ? 0.28 : 0.38, sustain: 0 }, volume: -14 }).connect(hatHp),
  );
  hits.set(42, (t, v) => chh.triggerAttackRelease(0.04, t, v));
  hits.set(46, (t, v) => ohh.triggerAttackRelease(0.3, t, v));

  // Toms
  const toms: [number, string][] = [[45, 'G2'], [48, 'C3'], [50, 'F3']];
  for (const [pitch, note] of toms) {
    const tom = keep(
      new Tone.MembraneSynth({ pitchDecay: 0.03, octaves: 2.2, envelope: { attack: 0.001, decay: isNeon ? 0.3 : 0.45, sustain: 0 }, volume: -6 }).connect(out),
    );
    hits.set(pitch, (t, v) => tom.triggerAttackRelease(note, 0.4, t, v));
  }

  // Cymbals
  const crHp = keep(new Tone.Filter({ type: 'highpass', frequency: 4500 }).connect(out));
  const crash = keep(
    new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.002, decay: 1.6, sustain: 0 }, volume: -15 }).connect(crHp),
  );
  hits.set(49, (t, v) => crash.triggerAttackRelease(1.5, t, v));
  const ride = keep(
    new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.7, release: 0.2 },
      harmonicity: 5.1,
      modulationIndex: 24,
      resonance: 5000,
      octaves: 1.2,
      volume: -26,
    }).connect(out),
  );
  hits.set(51, (t, v) => ride.triggerAttackRelease(380, 0.6, t, v));

  return { hits, nodes };
}

class DrumKit implements Instrument {
  output: Tone.Filter;
  private bus: Tone.ToneAudioNode;
  private voices: KitVoices;
  private extra: Tone.ToneAudioNode[] = [];
  private last = new Map<number, number>();

  constructor(variant: string) {
    this.output = new Tone.Filter({ type: 'lowpass', frequency: 20000, rolloff: -12 });
    if (variant === 'kit-lofi') {
      const drive = new Tone.Distortion({ distortion: 0.35, wet: 0.5 }).connect(this.output);
      const tone = new Tone.Filter({ type: 'lowpass', frequency: 5200, rolloff: -12 }).connect(drive);
      this.extra.push(drive, tone);
      this.bus = tone;
    } else {
      this.bus = this.output;
    }
    this.voices = buildKit(variant, this.bus);
  }
  trigger(pitch: number, _duration: number, time: number, velocity: number) {
    const hit = this.voices.hits.get(pitch);
    if (!hit) return;
    // Monophonic voices refuse two starts at the exact same time.
    const prev = this.last.get(pitch) ?? -1;
    const t = time <= prev ? prev + 0.002 : time;
    this.last.set(pitch, t);
    hit(t, velocity);
  }
  noteOn(pitch: number, velocity: number, time?: number) {
    this.trigger(pitch, 0.2, time ?? Tone.immediate(), velocity);
  }
  noteOff() {}
  setCutoff(v: number, time?: number) {
    this.output.frequency.rampTo(cutoffToHz(v), 0.05, time);
  }
  releaseAll() {}
  dispose() {
    this.voices.nodes.forEach((n) => n.dispose());
    this.extra.forEach((n) => n.dispose());
    this.output.dispose();
  }
}

/** key (trackId:instrument) registers a live plugin instance for its GUI and MCP. */
export function createInstrument(presetId: string, custom = customs.get(presetId), key?: string, params?: Record<string, number>): Instrument {
  if (presetId === AUDIO_INPUT) return new AudioTrackInput();
  if (custom?.source === 'wam' && custom.wam) return new WamInstrument(custom.wam.url, custom.wam.state, key);
  if (custom?.source === 'native' && custom.native) return new NativeInstrument(custom, key);
  if (custom) return new SampleInstrument(custom);
  const preset = presetById(presetId);
  if (preset?.factory) return new SampleInstrument(preset.factory);
  if (preset?.kind === 'drums') return new DrumKit(presetId);
  return new MelodicInstrument(presetId, params);
}

/** Small seeded PRNG (mulberry32): the reverb must sound the same on every render. */
export function seeded(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Synthetic stereo impulse response for the shared reverb (no IR files needed). Deterministic, so
 * repeated renders (exports, analysis, stems) are identical. */
export function makeImpulse(seconds: number, decay = 3): Tone.ToneAudioBuffer {
  const rate = Tone.getContext().sampleRate;
  const len = Math.floor(rate * seconds);
  const chans = [new Float32Array(len), new Float32Array(len)];
  const rnd = seeded(0x0b5e7a11);
  for (const ch of chans) {
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (rnd() * 2 - 1) * Math.pow(1 - t, decay) * (i < rate * 0.004 ? i / (rate * 0.004) : 1);
    }
  }
  return Tone.ToneAudioBuffer.fromArray(chans);
}
