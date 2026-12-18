// Transport events are handed to the audio graph ahead of time by Tone's clock. On a busy page
// (especially a phone) a long main-thread frame can make that hand-off late: notes then start after
// their scheduled time, which is heard as dropped or sharp attacks (pops/crackles). Keep a little
// scheduling headroom and widen it automatically when a scheduled event arrives too close to "now".
// This does not delay live keyboard playing: live notes already use Tone.immediate().

export const BASE_LOOKAHEAD_SECONDS = 0.1;
export const MOBILE_LOOKAHEAD_SECONDS = 0.3;
export const MAX_LOOKAHEAD_SECONDS = 0.5;
/** A scheduled note with less than this much lead is one main-thread hiccup away from starting late. */
export const MIN_LEAD_SECONDS = 0.015;
export const TONE_CLOCK_INTERVAL_SECONDS = 0.05;

/** Phones, tablets and touch laptops use a wider initial scheduling window. */
export function handheldNavigator(
  nav: (Pick<Navigator, 'maxTouchPoints'> & { userAgentData?: { mobile?: boolean } }) | undefined,
  coarsePointer: boolean,
): boolean {
  return !!nav && (nav.userAgentData?.mobile === true || nav.maxTouchPoints > 0 || coarsePointer);
}

function isHandheld(): boolean {
  if (typeof navigator === 'undefined') return false;
  let coarse = false;
  try {
    coarse = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  } catch {
    // no matchMedia (server/Node): treat as desktop
  }
  return handheldNavigator(navigator, coarse);
}

export function initialLookaheadSeconds(): number {
  return isHandheld() ? MOBILE_LOOKAHEAD_SECONDS : BASE_LOOKAHEAD_SECONDS;
}

export interface SchedulerStats {
  initialLookAheadMs: number;
  lookAheadMs: number;
  lateEvents: number;
  headroomRaises: number;
}

export class SchedulerGuard {
  readonly initialLookAhead: number;
  lookAhead: number;
  lateEvents = 0;
  headroomRaises = 0;

  constructor(initialLookAhead = BASE_LOOKAHEAD_SECONDS) {
    this.initialLookAhead = initialLookAhead;
    this.lookAhead = initialLookAhead;
  }

  /**
   * Report the lead time of a scheduled event (AudioContext seconds minus now). Returns the new
   * look-ahead in seconds when the guard raised it, otherwise null.
   */
  observeLead(leadSeconds: number): number | null {
    if (!Number.isFinite(leadSeconds) || leadSeconds >= MIN_LEAD_SECONDS) return null;
    this.lateEvents++;
    if (this.lookAhead >= MAX_LOOKAHEAD_SECONDS) return null;
    // Jump to at least 300 ms (a bad tick usually means the main thread is under real pressure),
    // then grow in 100 ms steps until the cap.
    const next = Math.min(MAX_LOOKAHEAD_SECONDS, Math.max(MOBILE_LOOKAHEAD_SECONDS, this.lookAhead + 0.1));
    if (next <= this.lookAhead) return null;
    this.lookAhead = next;
    this.headroomRaises++;
    return next;
  }

  stats(): SchedulerStats {
    return {
      initialLookAheadMs: Math.round(this.initialLookAhead * 1000),
      lookAheadMs: Math.round(this.lookAhead * 1000),
      lateEvents: this.lateEvents,
      headroomRaises: this.headroomRaises,
    };
  }
}

export const schedulerGuard = new SchedulerGuard(initialLookaheadSeconds());
