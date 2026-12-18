export interface MoaClockMessage {
  time: number;
  beat: number;
  bpm: number;
}

export interface MoaDsp {
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
  setClock?(c: MoaClockMessage): void;
}

export declare class TuneUp implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[]): void;
  readonly target: number;
  readonly f0: number;
  readonly voiced: boolean;
  readonly ratio: number;
}
export declare class MultibandGlue implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
}
export declare class StutterGate implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  setClock(c: MoaClockMessage): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
}
export declare class Thickener implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
}
export declare class CloudReverb implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
}
export declare class TempoEcho implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  setClock(c: MoaClockMessage): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
}
export declare class WideChorus implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
}
export declare class MoaLimiter implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[]): void;
  readonly latency: number;
  readonly reductionDb: number;
}
export declare class BassBloom implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
}
export declare class AutoPan implements MoaDsp {
  constructor(fs: number);
  set(p: Record<string, number> | null | undefined): void;
  process(input: Float32Array[], output: Float32Array[], now?: number): void;
}

export declare const MOA_DSP_CLASSES: Record<string, new (fs: number) => MoaDsp>;
export declare const MOA_DSP_IDS: string[];
export declare const TUNE_SCALES: number[][];
export declare const STUTTER_PATTERNS: number[][];
export declare function createMoaDsp(pluginId: string, fs: number, params?: Record<string, number> | null): MoaDsp | null;
