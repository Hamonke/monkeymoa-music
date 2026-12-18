// Audio side of the MonkeyMoa Plugin Suite: loads the DSP worklet into a context (live or offline)
// and wraps one worklet node per slot. The catalog/defaults live in src/moaPlugins.ts.
import { defaultMoaParams, moaLatencySamples } from '../moaPlugins';
import { moaWorkletSource } from './worklets/moa.worklet';

export interface MoaClock {
  /** AudioContext time (seconds) of the anchor. */
  time: number;
  /** Song beat at that time. */
  beat: number;
  bpm: number;
}

const loaded = new WeakMap<BaseAudioContext, Promise<boolean>>();

/** Register the MonkeyMoa processors in a context, once. False where AudioWorklet is unavailable. */
export function loadMoaWorklets(ctx: BaseAudioContext): Promise<boolean> {
  let p = loaded.get(ctx);
  if (!p) {
    p = ctx.audioWorklet
      ? ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([moaWorkletSource()], { type: 'application/javascript' }))).then(
          () => true,
          (e) => {
            console.warn('[monkeymoa] moa worklets unavailable:', e);
            return false;
          },
        )
      : Promise.resolve(false);
    loaded.set(ctx, p);
  }
  return p;
}

/**
 * One running MonkeyMoa effect: an AudioWorkletNode of the shared 'moa-effect' processor, its
 * parameters and clock sent over the port (cheap knob updates, no graph rebuild).
 */
export class MoaEffect {
  readonly pluginId: string;
  readonly node: AudioWorkletNode;
  /** True while this effect is inserted in the FxChain (its look-ahead latency counts). */
  inPath = false;
  private params: Record<string, number>;
  private sentParams = '';
  private sentClock = '';

  constructor(raw: BaseAudioContext, pluginId: string, params: Record<string, number>) {
    this.pluginId = pluginId;
    this.params = { ...defaultMoaParams(pluginId), ...params };
    this.node = new AudioWorkletNode(raw, 'moa-effect', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: 'explicit',
      processorOptions: { pluginId, params: this.params },
    });
    this.sentParams = JSON.stringify(this.params);
  }

  set(params: Record<string, number>) {
    this.params = params;
    const sig = JSON.stringify(params);
    if (sig === this.sentParams) return;
    this.sentParams = sig;
    this.node.port.postMessage({ params });
  }

  setClock(clock: MoaClock) {
    const sig = `${clock.time}|${clock.beat}|${clock.bpm}`;
    if (sig === this.sentClock) return;
    this.sentClock = sig;
    this.node.port.postMessage({ clock });
  }

  /** Samples of look-ahead delay this effect currently adds. */
  get latency() {
    return moaLatencySamples(this.pluginId, this.params, this.node.context.sampleRate);
  }

  dispose() {
    try {
      this.node.port.postMessage({ dispose: true });
      this.node.port.onmessage = null;
      this.node.disconnect();
    } catch {
      // already gone: nothing to release
    }
  }
}
