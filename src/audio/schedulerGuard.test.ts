import { describe, expect, it } from 'vitest';
import {
  BASE_LOOKAHEAD_SECONDS,
  handheldNavigator,
  MAX_LOOKAHEAD_SECONDS,
  MIN_LEAD_SECONDS,
  MOBILE_LOOKAHEAD_SECONDS,
  SchedulerGuard,
} from './schedulerGuard';

describe('audio scheduler headroom guard', () => {
  it('leaves healthy scheduler leads alone', () => {
    const g = new SchedulerGuard(BASE_LOOKAHEAD_SECONDS);
    expect(g.observeLead(MIN_LEAD_SECONDS)).toBeNull();
    expect(g.observeLead(0.09)).toBeNull();
    expect(g.stats()).toEqual({ initialLookAheadMs: 100, lookAheadMs: 100, lateEvents: 0, headroomRaises: 0 });
  });

  it('widens the window and counts a late or nearly-late scheduled note', () => {
    const g = new SchedulerGuard(BASE_LOOKAHEAD_SECONDS);
    expect(g.observeLead(-0.12)).toBe(MOBILE_LOOKAHEAD_SECONDS);
    expect(g.observeLead(0)).toBe(0.4);
    expect(g.observeLead(0.01)).toBe(MAX_LOOKAHEAD_SECONDS);
    expect(g.observeLead(-0.01)).toBeNull();
    expect(g.stats()).toEqual({ initialLookAheadMs: 100, lookAheadMs: 500, lateEvents: 4, headroomRaises: 3 });
  });

  it('starts touch devices with more headroom and caps at half a second', () => {
    expect(handheldNavigator({ maxTouchPoints: 5 }, false)).toBe(true);
    expect(handheldNavigator({ maxTouchPoints: 0, userAgentData: { mobile: true } }, false)).toBe(true);
    expect(handheldNavigator({ maxTouchPoints: 0 }, true)).toBe(true);
    expect(handheldNavigator({ maxTouchPoints: 0 }, false)).toBe(false);
    const g = new SchedulerGuard(MOBILE_LOOKAHEAD_SECONDS);
    g.observeLead(-1);
    g.observeLead(-1);
    expect(g.lookAhead).toBe(MAX_LOOKAHEAD_SECONDS);
  });
});
