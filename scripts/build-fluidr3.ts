#!/usr/bin/env node
// Rebuilds the bundled FluidR3 (MIT) sampled instruments:
//   public/instruments/fluidr3/<sample id>.wav   (mono, 16-bit PCM, source sample rate)
//   src/audio/factorySamples.generated.ts         (sample files + built-in preset definitions)
// The source SoundFont is NOT committed (148 MB); point SF2_PATH at FluidR3_GM.sf2.
//   SF2_PATH=C:\path\to\FluidR3_GM.sf2 npx vite-node scripts/build-fluidr3.ts
//
// The zone conversion (root/key range/tune/gain/loop seconds/envelope) mirrors
// instrumentFromSoundFont() in src/importers.ts so the presets sound like the SoundFont import.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SoundFont } from '../src/audio/soundfont';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sf2Path = process.env.SF2_PATH ?? process.argv[2];
if (!sf2Path || !fs.existsSync(sf2Path)) {
  console.error('Set SF2_PATH (or pass the path) to the FluidR3_GM.sf2 file.');
  process.exit(1);
}

const OUT_DIR = path.join(root, 'public', 'instruments', 'fluidr3');
const MANIFEST_PATH = path.join(root, 'src', 'audio', 'factorySamples.generated.ts');

interface Pick {
  program: number;
  id: string;
  name: string;
  category: string;
  description: string;
  cutoff: number;
}

// The FluidR3 GM presets we ship. Program numbers are General MIDI program numbers in bank 0.
const PICKS: Pick[] = [
  { program: 0, id: 'fluid-grand-piano', name: 'Concert Grand', category: 'Keys', description: 'Full, resonant acoustic grand piano', cutoff: 0.9 },
  { program: 4, id: 'fluid-rhodes-ep', name: 'Rhodes Electric', category: 'Keys', description: 'Classic warm tine electric piano', cutoff: 0.86 },
  { program: 11, id: 'fluid-vibraphone', name: 'Vibraphone', category: 'Keys', description: 'Soft, shimmering vibraphone mallets', cutoff: 0.9 },
  { program: 12, id: 'fluid-marimba', name: 'Marimba', category: 'Keys', description: 'Warm wooden marimba', cutoff: 0.88 },
  { program: 16, id: 'fluid-drawbar-organ', name: 'Drawbar Organ', category: 'Keys', description: 'Classic tonewheel drawbar organ', cutoff: 0.82 },
  { program: 98, id: 'fluid-crystal', name: 'Crystal', category: 'Keys', description: 'Glassy bell-like crystal keys', cutoff: 0.95 },
  { program: 24, id: 'fluid-nylon-guitar', name: 'Nylon Guitar', category: 'Guitars', description: 'Warm fingerstyle classical guitar', cutoff: 0.86 },
  { program: 25, id: 'fluid-steel-guitar', name: 'Steel String Guitar', category: 'Guitars', description: 'Bright acoustic steel-string guitar', cutoff: 0.9 },
  { program: 32, id: 'fluid-acoustic-bass', name: 'Acoustic Bass', category: 'Bass', description: 'Woody upright acoustic bass', cutoff: 0.64 },
  { program: 33, id: 'fluid-fingered-bass', name: 'Fingered Electric Bass', category: 'Bass', description: 'Round sampled fingered bass', cutoff: 0.66 },
  { program: 46, id: 'fluid-harp', name: 'Concert Harp', category: 'Pads & Strings', description: 'Plucked orchestral harp', cutoff: 0.9 },
  { program: 48, id: 'fluid-strings', name: 'String Ensemble', category: 'Pads & Strings', description: 'Lush natural string section', cutoff: 0.8 },
  { program: 52, id: 'fluid-ahh-choir', name: 'Ahh Choir', category: 'Pads & Strings', description: 'Warm mixed choir singing “ahh”', cutoff: 0.76 },
  { program: 89, id: 'fluid-warm-pad', name: 'Warm Pad', category: 'Pads & Strings', description: 'Lush sampled warm analog pad', cutoff: 0.72 },
  { program: 56, id: 'fluid-trumpet', name: 'Trumpet', category: 'Brass & Winds', description: 'Bright solo brass trumpet', cutoff: 0.86 },
  { program: 61, id: 'fluid-brass-section', name: 'Brass Section', category: 'Brass & Winds', description: 'Full ensemble brass section', cutoff: 0.84 },
  { program: 65, id: 'fluid-alto-sax', name: 'Alto Sax', category: 'Brass & Winds', description: 'Reedy alto saxophone lead', cutoff: 0.84 },
  { program: 73, id: 'fluid-flute', name: 'Flute', category: 'Brass & Winds', description: 'Airy orchestral flute', cutoff: 0.86 },
];

interface SampleFile {
  id: string;
  file: string;
  name: string;
  bytes: number;
}

/** Mono float → 16-bit PCM WAV; byte-for-byte the same encoder as encodeMonoWav() in src/audio/samples.ts. */
function encodeMonoWav(pcm: Float32Array, sampleRate: number): ArrayBuffer {
  const n = pcm.length;
  const data = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  data.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, sampleRate, true);
  data.setUint32(28, sampleRate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  str(36, 'data');
  data.setUint32(40, n * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, pcm[i]));
    data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return data.buffer;
}

/** Same hash as samples.ts hashId(): 'smp_' + first 8 bytes of SHA-256, in hex. */
function sampleId(wav: ArrayBuffer): string {
  return 'smp_' + crypto.createHash('sha256').update(Buffer.from(wav)).digest('hex').slice(0, 16);
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

const data = fs.readFileSync(sf2Path);
const sf = new SoundFont(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const samplesById = new Map<string, SampleFile>();
const presets: unknown[] = [];

for (const pick of PICKS) {
  const info = sf.presets.find((p) => p.bank === 0 && p.program === pick.program);
  if (!info) throw new Error(`FluidR3 preset not found: GM program ${pick.program}`);
  const { zones, samples } = sf.buildPreset(info.index);
  if (!zones.length || !samples.length) throw new Error(`FluidR3 preset "${info.name}" has no playable samples`);
  const ids = samples.map((s, i) => {
    const wav = encodeMonoWav(s.pcm, s.sampleRate);
    const id = sampleId(wav);
    if (!samplesById.has(id)) {
      const file = `instruments/fluidr3/${id}.wav`;
      samplesById.set(id, { id, file, name: `FluidR3 ${pick.name} ${i + 1}`, bytes: wav.byteLength });
      fs.writeFileSync(path.join(root, 'public', file), Buffer.from(wav));
    }
    return id;
  });
  const parsed = zones.map((z) => {
    const rate = samples[z.sampleIndex].sampleRate;
    return {
      sampleId: ids[z.sampleIndex],
      root: z.root,
      lo: z.lo,
      hi: z.hi,
      tune: z.tune,
      // SoundFont samples are mostly full-scale: −6 dB keeps them level with the built-in sounds.
      gain: +(z.gain * 0.5).toFixed(4),
      ...(z.loopStart !== undefined ? { loopStart: z.loopStart / rate, loopEnd: z.loopEnd! / rate } : {}),
    };
  });
  const preset = {
    id: pick.id,
    name: pick.name,
    kind: 'instrument',
    category: pick.category,
    description: pick.description,
    cutoff: pick.cutoff,
    factory: {
      id: pick.id,
      name: pick.name,
      kind: 'instrument',
      source: 'soundfont',
      zones: parsed,
      attack: median(zones.map((z) => z.attack)),
      release: Math.max(0.03, median(zones.map((z) => z.release))),
    },
  };
  presets.push(preset);
  const bytes = samples.reduce((n, s) => n + s.pcm.length * 2, 0);
  console.log(`${pick.id}\t“${info.name}” → ${zones.length} zones / ${samples.length} samples / ${(bytes / 1048576).toFixed(2)} MB`);
}

const files = [...samplesById.values()].sort((a, b) => a.id.localeCompare(b.id));
const total = files.reduce((n, f) => n + f.bytes, 0);
const manifest = [
  '// AUTO-GENERATED by scripts/build-fluidr3.ts — do not edit by hand.',
  '// Source: FluidR3_GM.sf2 (Fluid (R3) SoundFont, Copyright (c) 2000-2002, 2008 Frank Wen, MIT licence).',
  '// Samples are mono 16-bit WAVs at the SoundFont’s original sample rate, with zone loop points in seconds.',
  "import type { InstrumentPreset } from './instruments';",
  '',
  'export interface FluidSampleFile {',
  '  /** sha256 of the WAV, “smp_” + first 8 bytes in hex — the id importBundledSample() derives. */',
  '  id: string;',
  '  /** Path under public/, relative to the app root. */',
  '  file: string;',
  '  name: string;',
  '  bytes: number;',
  '}',
  '',
  `export const FLUIDR3_SAMPLES: FluidSampleFile[] = ${JSON.stringify(files, null, 2)};`,
  '',
  `export const FLUIDR3_PRESETS: InstrumentPreset[] = ${JSON.stringify(presets, null, 2)};`,
  '',
].join('\n');
fs.writeFileSync(MANIFEST_PATH, manifest);

console.log(`\n${PICKS.length} presets, ${files.length} unique WAV files, ${(total / 1048576).toFixed(2)} MB → public/instruments/fluidr3/`);
console.log(`Manifest: ${path.relative(root, MANIFEST_PATH)}`);
