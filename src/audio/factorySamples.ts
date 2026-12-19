// Bundled factory samples: FluidR3 (MIT) WAVs and Meta Open Sound (CC0) OGGs. The built-in presets live
// in factorySamples.generated.ts and metaSamples.generated.ts. Their files are fetched + decoded once per
// session, asynchronously, so SampleInstrument's zone lookups find their buffers without blocking startup.
import type { Project } from '../types';
import { FLUIDR3_PRESETS, FLUIDR3_SAMPLES } from './factorySamples.generated';
import { META_PRESETS, META_SAMPLES } from './metaSamples.generated';
import { getBuffer, importBundledSample, notifySamplesChanged } from './samples';

export const FACTORY_PRESET_IDS: ReadonlySet<string> = new Set([...FLUIDR3_PRESETS, ...META_PRESETS].map((p) => p.id));
export const isFactoryPreset = (id: string) => FACTORY_PRESET_IDS.has(id);

interface BundledFile {
  id: string;
  file: string;
  name: string;
  bytes: number;
  mime: string;
}

const BUNDLED_FILES: BundledFile[] = [
  ...FLUIDR3_SAMPLES.map((s) => ({ ...s, mime: 'audio/wav' })),
  ...META_SAMPLES.map((s) => ({ ...s, mime: 'audio/ogg' })),
];

let preload: Promise<void> | null = null;

/** Fetch and decode all bundled factory samples. Idempotent; failures are logged, never thrown. */
export function preloadFactorySamples(): Promise<void> {
  return (preload ??= runPreload());
}

/** Resolves when every bundled sample has been tried (or immediately starts loading if needed). */
export function whenFactorySamplesReady(): Promise<void> {
  return preload ?? preloadFactorySamples();
}

/** Offline renders need the factory buffers before createInstrument() builds the track. */
export async function ensureFactorySamples(p: Pick<Project, 'tracks'>): Promise<void> {
  if (p.tracks.some((t) => FACTORY_PRESET_IDS.has(t.instrument))) await preloadFactorySamples();
}

async function runPreload(): Promise<void> {
  const queue = [...BUNDLED_FILES];
  const worker = async () => {
    while (queue.length) {
      const item = queue.shift()!;
      if (getBuffer(item.id)) continue;
      try {
        const res = await fetch(`./${item.file}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const info = await importBundledSample(await res.arrayBuffer(), item.name, item.mime);
        if (info?.id !== item.id) throw new Error(`unexpected sample id ${info?.id ?? '(none)'}`);
      } catch (e) {
        console.warn(`Bundled sample not loaded (${item.file}):`, e);
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: 6 }, () => worker()));
  } finally {
    // One rebuild when the whole factory batch is in memory (not once per file).
    notifySamplesChanged();
  }
}
