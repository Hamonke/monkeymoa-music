// The MonkeyMoa Plugin Suite effects as one AudioWorklet processor module: the DSP source text
// (moa-dsp.js, imported by the tests too) wrapped in a processor. Parameters and the tempo clock
// arrive on the port, so changing a knob never rebuilds the graph.
import dsp from './moa-dsp.js?raw';

/** Module source for audioWorklet.addModule (a blob URL). */
export function moaWorkletSource(): string {
  return `${dsp.replace(/^export /gm, '')}
class MoaEffectProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.dsp = createMoaDsp(o.pluginId, sampleRate, o.params || null);
    this.alive = true;
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.dispose) { this.alive = false; return; }
      if (!this.dsp) return;
      if (m.params) this.dsp.set(m.params);
      if (m.clock && this.dsp.setClock) this.dsp.setClock(m.clock);
    };
  }
  process(inputs, outputs) {
    if (!this.alive) return false;
    const out = outputs[0];
    if (!out || !out.length) return true;
    const n = out[0].length;
    const inp = inputs[0] && inputs[0].length ? inputs[0] : [new Float32Array(n), new Float32Array(n)];
    if (!this.dsp) {
      for (let c = 0; c < out.length; c++) out[c].set(inp[Math.min(c, inp.length - 1)]);
      return true;
    }
    this.dsp.process(inp, out, currentTime);
    return true;
  }
}
registerProcessor('moa-effect', MoaEffectProcessor);`;
}
