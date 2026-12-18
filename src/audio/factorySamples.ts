// Bundled FluidR3 (MIT) sampled instruments: the built-in presets live in
// factorySamples.generated.ts. Their WAVs are fetched + decoded once per session, asynchronously,
// so SampleInstrument's zone lookups find their buffers without blocking startup.
import type { Project } from '../types';
import { FLUIDR3_PRESETS, FLUIDR3_SAMPLES } from './factorySamples.generated';
import { getBuffer, importBundledSample, notifySamplesChanged } from './samples';

export const FACTORY_PRESET_IDS: ReadonlySet<string> = new Set(FLUIDR3_PRESETS.map((p) => p.id));
export const isFactoryPreset = (id: string) => FACTORY_PRESET_IDS.has(id);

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
  const queue = [...FLUIDR3_SAMPLES];
  const worker = async () => {
    while (queue.length) {
      const item = queue.shift()!;
      if (getBuffer(item.id)) continue;
      try {
        const res = await fetch(`./${item.file}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const info = await importBundledSample(await res.arrayBuffer(), item.name, 'audio/wav');
        if (info?.id !== item.id) throw new Error(`unexpected sample id ${info?.id ?? '(none)'}`);
      } catch (e) {
        console.warn(`FluidR3 sample not loaded (${item.file}):`, e);
      }
    }
  };
  try {
    await Promise.all(Array.from({ length: 6 }, () => worker()));
  } finally {
    // One rebuild when the whole factory batch is in memory (not 209, once per WAV).
    notifySamplesChanged();
  }
}
