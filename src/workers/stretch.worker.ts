// Vocal Tune, time-stretch and pitch-shift off the main thread (F23 + Vocal Tune).
import type { VocalTuneNote } from '../types';
import { processTunedChannel } from '../audio/vocalTune';

self.onmessage = (
  ev: MessageEvent<{ id: number; channels: Float32Array[]; factor: number; semitones: number; sampleRate: number; vocalTune?: VocalTuneNote[] }>,
) => {
  const { id, channels, factor, semitones, sampleRate, vocalTune } = ev.data;
  try {
    const out = channels.map((c) => processTunedChannel(c, factor, semitones, vocalTune, sampleRate));
    (self as unknown as Worker).postMessage({ id, ok: true, channels: out }, out.map((c) => c.buffer));
  } catch (e) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: (e as Error).message });
  }
};
