#!/usr/bin/env node
// Rebuilds the bundled Meta Open Sound (CC0 1.0) sampled instruments:
//   public/instruments/meta/<collection>/<stem>.ogg   (the official mono OGG previews, untouched)
//   public/licenses/meta-open-sound-cc0.txt            (the collection's CC0 1.0 licence text)
//   src/audio/metaSamples.generated.ts                 (sample files + built-in preset definitions)
//
// Source: https://github.com/facebookincubator/Meta-open-sound (pinned to one commit below).
// The three instruments are CC0: https://github.com/facebookincubator/Meta-open-sound#license
//
// We ship a curated subset rather than the full collections (46 MB + 16 MB + 25 MB of OGGs):
//   * every 2 semitones across the instrument's range (plus the top note), one natural string per note
//     for the guitars (the SFZ's first-position map, MIDI channel 1);
//   * two velocity layers per note, chosen by the sampler from velLo..velHi (0–127);
//   * the OGG previews are kept byte-for-byte and checked against the repository's SHA256SUMS.
//
// Run from the repo root:   npx vite-node scripts/build-meta-samples.ts
// Existing valid files are reused, so re-running after editing a preset is quick.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'facebookincubator/Meta-open-sound';
const COMMIT = '514c926efecdb3c7812bf00eedf8e5c8d61dd681';
const RAW = `https://raw.githubusercontent.com/${REPO}/${COMMIT}`;
const LICENSE_URL = `${RAW}/systems/instruments/meta-piano/LICENSE`;
const OUT_DIR = path.join(root, 'public', 'instruments', 'meta');
const MANIFEST_PATH = path.join(root, 'src', 'audio', 'metaSamples.generated.ts');
const LICENSE_PATH = path.join(root, 'public', 'licenses', 'meta-open-sound-cc0.txt');

interface LayerPick {
  /** Velocity token in the file name: Vel02, Vel01Finger, … */
  token: string;
  /** Human label used in the sample name, e.g. mp / mf. */
  label: string;
  /** MIDI velocity band (0–127) this layer is chosen for. */
  velLo: number;
  velHi: number;
  /**
   * Zone gain. The raw recordings peak between about −11 and −28 dBFS, much quieter than the
   * FluidR3 samples; the gains below bring each layer's decoded mean peak to about −13 dBFS
   * (FluidR3's 0.2624 gain on full-scale WAVs), so velocity controls loudness and the layers
   * control timbre. Measured over all curated OGGs in Chrome; see NOTICE.md.
   */
  gain: number;
}

interface Pick {
  dir: string;
  id: string;
  name: string;
  category: string;
  description: string;
  cutoff: number;
  /** Semitone spacing of the sampled roots. */
  step: number;
  attack: number;
  release: number;
  layers: LayerPick[];
}

const PICKS: Pick[] = [
  {
    dir: 'meta-piano',
    id: 'meta-piano',
    name: 'Meta Piano',
    category: 'Keys',
    description: 'Warm recorded upright piano, two dynamic layers',
    cutoff: 0.92,
    step: 2,
    attack: 0.002,
    release: 0.8,
    layers: [
      { token: 'Vel02', label: 'mp', velLo: 0, velHi: 75, gain: 0.953 },
      { token: 'Vel03', label: 'mf', velLo: 76, velHi: 127, gain: 0.558 },
    ],
  },
  {
    dir: 'meta-nylon-guitar',
    id: 'meta-nylon-guitar',
    name: 'Meta Nylon Guitar',
    category: 'Guitars',
    description: 'Recorded nylon-string classical guitar — fingerstyle and light pick',
    cutoff: 0.88,
    step: 2,
    attack: 0.002,
    release: 1.3,
    layers: [
      { token: 'Vel01Finger', label: 'fingerstyle', velLo: 0, velHi: 75, gain: 2.38 },
      { token: 'Vel02Pick', label: 'light pick', velLo: 76, velHi: 127, gain: 3.07 },
    ],
  },
  {
    dir: 'meta-steel-guitar',
    id: 'meta-steel-guitar',
    name: 'Meta Steel Guitar',
    category: 'Guitars',
    description: 'Recorded steel-string acoustic guitar, soft and medium strokes',
    cutoff: 0.9,
    step: 2,
    attack: 0.002,
    release: 1.3,
    layers: [
      { token: 'Vel01', label: 'soft', velLo: 0, velHi: 75, gain: 1.54 },
      { token: 'Vel02', label: 'medium', velLo: 76, velHi: 127, gain: 1.468 },
    ],
  },
];

interface Manifest {
  id: string;
  samples: { file: string }[];
  ogg_dir: string;
  license: string;
}

interface SampleRecord {
  stem: string;
  layer: string;
  midi: number;
  string?: string;
}

interface SampleOut {
  id: string;
  file: string;
  name: string;
  bytes: number;
}

const sha256 = (data: Buffer | string) => crypto.createHash('sha256').update(data).digest('hex');
const sampleId = (data: Buffer) => 'smp_' + sha256(data).slice(0, 16);

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "As4" → 70, "C4" → 60 (the collections use s for sharp). */
function noteToMidi(note: string): number {
  const m = /^([A-G])(s?)(\d)$/.exec(note);
  if (!m) throw new Error(`Bad note token "${note}"`);
  return (Number(m[3]) + 1) * 12 + PC[m[1]] + (m[2] ? 1 : 0);
}

/** A root every `step` semitones from min to max, always including max. */
function rootsFor(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  for (let r = min; r <= max; r += step) out.push(r);
  if (out[out.length - 1] !== max) out.push(max);
  return out;
}

/** Read the first-position string choice for every key from the SFZ's MIDI channel 1 block. */
function defaultStringsFromSfz(sfz: string): Map<number, string> {
  const start = sfz.indexOf('<master> lochan=1 hichan=1');
  if (start < 0) throw new Error('SFZ has no MIDI channel 1 (first-position) block');
  const next = sfz.indexOf('<master>', start + 10);
  const block = sfz.slice(start, next < 0 ? undefined : next);
  const map = new Map<number, string>();
  for (const line of block.split(/\r?\n/)) {
    const m = /^<region> key=(\d+) sample=(\S+)/.exec(line.trim());
    if (!m) continue;
    const key = Number(m[1]);
    if (map.has(key)) continue;
    const s = /_(String\w+?)_Vel/.exec(m[2]);
    if (!s) throw new Error(`Cannot read the string from SFZ sample ${m[2]}`);
    map.set(key, s[1]);
  }
  if (!map.size) throw new Error('SFZ channel 1 block had no regions');
  return map;
}

/** Parse "sha  path" lines. */
function parseSums(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/.exec(line);
    if (m) map.set(m[2], m[1]);
  }
  return map;
}

async function fetchBuffer(url: string, tries = 3): Promise<Buffer> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'MonkeyMoa-Studio sample build (+https://music.monkeymoa.com)' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      last = e;
      if (i < tries - 1) await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw new Error(`GET ${url} failed: ${last instanceof Error ? last.message : String(last)}`);
}

/** Verify a fetched artefact against the repo SHA256SUMS (path is relative to the collection). */
function verify(sumMap: Map<string, string>, rel: string, data: Buffer): void {
  const expected = sumMap.get(rel);
  if (!expected) throw new Error(`SHA256SUMS has no entry for ${rel}`);
  const got = sha256(data);
  if (got !== expected) throw new Error(`Checksum mismatch for ${rel}: ${got} != ${expected}`);
}

/** Download (or reuse) one OGG, verify it against SHA256SUMS, and return the bytes + id. */
async function ensureOgg(dir: string, sumMap: Map<string, string>, stem: string): Promise<{ data: Buffer; id: string; file: string }> {
  const rel = `ogg/${stem}.ogg`;
  const expected = sumMap.get(rel);
  if (!expected) throw new Error(`SHA256SUMS has no entry for ${rel}`);
  const outFile = path.join(OUT_DIR, dir, `${stem}.ogg`);
  let data: Buffer | undefined;
  if (fs.existsSync(outFile)) {
    const existing = fs.readFileSync(outFile);
    if (sha256(existing) === expected) data = existing;
  }
  if (!data) {
    data = await fetchBuffer(`${RAW}/systems/instruments/${dir}/${rel}`);
    if (sha256(data) !== expected) throw new Error(`Downloaded ${dir}/${rel} does not match SHA256SUMS`);
    if (data.subarray(0, 4).toString('ascii') !== 'OggS') throw new Error(`${dir}/${rel} is not an Ogg file`);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, data);
  }
  return { data, id: sampleId(data), file: `instruments/meta/${dir}/${stem}.ogg` };
}

interface ZoneOut {
  sampleId: string;
  root: number;
  lo: number;
  hi: number;
  tune: number;
  gain: number;
  velLo: number;
  velHi: number;
}

const samplesById = new Map<string, SampleOut>();
const presets: unknown[] = [];
const summary: string[] = [];
let licenseText: string | null = null;

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const pick of PICKS) {
  const dir = pick.dir;
  const base = `${RAW}/systems/instruments/${dir}`;
  const sums = parseSums((await fetchBuffer(`${base}/SHA256SUMS`)).toString('utf8'));
  const manifestBytes = await fetchBuffer(`${base}/manifest.json`);
  verify(sums, 'manifest.json', manifestBytes);
  const manifest = JSON.parse(manifestBytes.toString('utf8')) as Manifest;
  if (manifest.license !== 'CC0-1.0') throw new Error(`${dir}: unexpected licence ${manifest.license}`);
  const lic = await fetchBuffer(`${base}/LICENSE`);
  verify(sums, 'LICENSE', lic);
  if (licenseText === null) licenseText = lic.toString('utf8');
  else if (licenseText !== lic.toString('utf8')) throw new Error(`${dir}: LICENSE differs from meta-piano/LICENSE`);

  const sfzBuf = await fetchBuffer(`${base}/${dir}.sfz`);
  verify(sums, `${dir}.sfz`, sfzBuf);
  const sfzText = sfzBuf.toString('utf8');

  const isPiano = dir === 'meta-piano';
  const records: SampleRecord[] = [];
  for (const entry of manifest.samples ?? []) {
    const file = entry.file;
    if (isPiano) {
      const m = /^INSPiano_(Vel\d+)_([A-G]s?\d)_01\.wav$/.exec(file);
      if (!m) throw new Error(`${dir}: unexpected sample file name ${file}`);
      records.push({ stem: file.replace(/\.wav$/, ''), layer: m[1], midi: noteToMidi(m[2]) });
    } else {
      const m = /^INSGuitar(?:Nylon|Steel)_(String\w+?)_(Vel\w+?)_([A-G]s?\d)_01\.wav$/.exec(file);
      if (!m) throw new Error(`${dir}: unexpected sample file name ${file}`);
      records.push({ stem: file.replace(/\.wav$/, ''), layer: m[2], midi: noteToMidi(m[3]), string: m[1] });
    }
  }

  const defaultStrings = isPiano ? null : defaultStringsFromSfz(sfzText);
  const minMidi = defaultStrings ? Math.min(...defaultStrings.keys()) : Math.min(...records.map((r) => r.midi));
  const maxMidi = defaultStrings ? Math.max(...defaultStrings.keys()) : Math.max(...records.map((r) => r.midi));
  const roots = rootsFor(minMidi, maxMidi, pick.step);

  // Which natural string does the SFZ's channel 1 play for each root? (Guitars only.)
  const rootString = (root: number): string | undefined => {
    if (!defaultStrings) return undefined;
    const s = defaultStrings.get(root);
    if (!s) throw new Error(`${dir}: SFZ channel 1 has no string for root ${root}`);
    return s;
  };

  // Pick the source record for every (root, layer): exact pitch, layer token, and the natural string.
  const layersOut: ZoneOut[] = [];
  let fileBytes = 0;
  for (const layer of pick.layers) {
    for (let i = 0; i < roots.length; i++) {
      const root = roots[i];
      const wantString = rootString(root);
      const matches = records.filter((r) => r.midi === root && r.layer === layer.token && (wantString === undefined || r.string === wantString));
      if (matches.length !== 1) throw new Error(`${dir}: expected one ${layer.token} sample for root ${root}${wantString ? ` on ${wantString}` : ''}, found ${matches.length}`);
      const rec = matches[0];
      const { data, id, file } = await ensureOgg(dir, sums, rec.stem);
      if (data.length < 1000) throw new Error(`${file}: suspiciously small (${data.length} bytes)`);
      if (!samplesById.has(id)) samplesById.set(id, { id, file, name: rec.stem, bytes: data.length });
      fileBytes += data.length;
      const lo = i === 0 ? 0 : Math.floor((roots[i - 1] + root) / 2) + 1;
      const hi = i === roots.length - 1 ? 127 : Math.floor((root + roots[i + 1]) / 2);
      layersOut.push({ sampleId: id, root, lo, hi, tune: 0, gain: layer.gain, velLo: layer.velLo, velHi: layer.velHi });
    }
  }
  // Root/range sanity: every zone exists across every layer, and coverage is continuous.
  for (const layer of pick.layers) {
    const zs = layersOut.filter((z) => z.velLo === layer.velLo).sort((a, b) => a.root - b.root);
    if (zs.length !== roots.length) throw new Error(`${dir}: layer ${layer.token} has ${zs.length} zones for ${roots.length} roots`);
    if (zs[0].lo !== 0 || zs[zs.length - 1].hi !== 127) throw new Error(`${dir}: layer ${layer.token} does not cover 0..127`);
    for (let i = 1; i < zs.length; i++) if (zs[i].lo !== zs[i - 1].hi + 1) throw new Error(`${dir}: gap between zones ${zs[i - 1].root} and ${zs[i].root}`);
  }

  presets.push({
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
      source: 'sampler',
      zones: layersOut,
      attack: pick.attack,
      release: pick.release,
    },
  });

  summary.push(`${pick.id}\t${roots.length} roots × ${pick.layers.length} layers = ${layersOut.length} zones, ${(fileBytes / 1048576).toFixed(2)} MB, MIDI ${minMidi}–${maxMidi}`);
  console.log(summary[summary.length - 1]);
  if (isPiano) {
    for (const z of layersOut.slice(0, 2)) console.log(`  e.g. root ${z.root} → lo ${z.lo}, hi ${z.hi}, gain ${z.gain}, vel ${z.velLo}–${z.velHi}`);
  }
}

if (licenseText === null) throw new Error('No licence text was fetched');
fs.mkdirSync(path.dirname(LICENSE_PATH), { recursive: true });
fs.writeFileSync(LICENSE_PATH, licenseText);

const files = [...samplesById.values()].sort((a, b) => a.file.localeCompare(b.file, 'en'));
const total = files.reduce((n, f) => n + f.bytes, 0);
// Drop stale OGGs from a previous selection (so the directory matches META_SAMPLES exactly).
const kept = new Set(files.map((f) => path.resolve(root, 'public', f.file)));
const sweep = (dir: string) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      sweep(p);
      if (fs.readdirSync(p).length === 0) fs.rmdirSync(p);
    } else if (!kept.has(path.resolve(p))) {
      fs.rmSync(p);
    }
  }
};
sweep(OUT_DIR);

const generated = [
  '// AUTO-GENERATED by scripts/build-meta-samples.ts — do not edit by hand.',
  '// Source: Meta Open Sound — Meta Piano, Meta Nylon Guitar, Meta Steel Guitar (CC0 1.0 Universal).',
  `// https://github.com/facebookincubator/Meta-open-sound @ ${COMMIT}`,
  '// The OGG previews are unmodified. Sampled every 2 semitones (plus the top note), two velocity layers per root;',
  '// the guitars use the first-position string map from the official SFZ. Licence: public/licenses/meta-open-sound-cc0.txt.',
  "import type { InstrumentPreset } from './instruments';",
  '',
  'export interface MetaSampleFile {',
  '  /** sha256 of the OGG, “smp_” + first 8 bytes in hex — the id importBundledSample() derives. */',
  '  id: string;',
  '  /** Path under public/, relative to the app root. */',
  '  file: string;',
  '  /** Original Meta Open Sound file stem. */',
  '  name: string;',
  '  bytes: number;',
  '}',
  '',
  `export const META_SAMPLES: MetaSampleFile[] = ${JSON.stringify(files, null, 2)};`,
  '',
  '// Zones also carry velLo / velHi (MIDI velocity 0–127): the sampler reads them from the zone object.',
  'const META_PRESET_DATA = ' + JSON.stringify(presets, null, 2) + ';',
  'export const META_PRESETS: InstrumentPreset[] = META_PRESET_DATA as unknown as InstrumentPreset[];',
  '',
].join('\n');
fs.writeFileSync(MANIFEST_PATH, generated);

console.log(`\n${PICKS.length} presets, ${files.length} unique OGG files, ${(total / 1048576).toFixed(2)} MB → public/instruments/meta/`);
console.log(`Manifest: ${path.relative(root, MANIFEST_PATH)}`);
console.log(`Licence:  ${path.relative(root, LICENSE_PATH)}`);
console.log(`Source commit: https://github.com/${REPO}/commit/${COMMIT}`);
