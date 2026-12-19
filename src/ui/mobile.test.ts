import { describe, expect, it } from 'vitest';
import { MOBILE_MORE_PANELS, MOBILE_TABS, isMobileSize, isMorePanel, mobileTabFor } from './mobile';

describe('mobile studio layout', () => {
  it('detects phones in portrait, Android widths and phone landscape, not desktop', () => {
    expect(isMobileSize(390, 844)).toBe(true);
    expect(isMobileSize(360, 800)).toBe(true);
    expect(isMobileSize(844, 390)).toBe(true); // iPhone 13 landscape
    expect(isMobileSize(932, 430)).toBe(true); // large phone landscape
    expect(isMobileSize(760, 500)).toBe(true); // breakpoint boundary
    expect(isMobileSize(761, 500)).toBe(false);
    expect(isMobileSize(1024, 768)).toBe(false);
    expect(isMobileSize(1440, 900)).toBe(false);
  });

  it('maps store view flags onto the six bottom tabs without losing a panel', () => {
    expect(MOBILE_TABS).toEqual(['song', 'sounds', 'edit', 'mix', 'fx', 'more']);
    expect(mobileTabFor({ bottom: null, libraryOpen: false })).toBe('song');
    expect(mobileTabFor({ bottom: null, libraryOpen: true })).toBe('sounds');
    expect(mobileTabFor({ bottom: 'editor', libraryOpen: true })).toBe('edit');
    expect(mobileTabFor({ bottom: 'mixer', libraryOpen: false })).toBe('mix');
    expect(mobileTabFor({ bottom: 'fx', libraryOpen: false })).toBe('fx');
    for (const panel of MOBILE_MORE_PANELS) {
      expect(isMorePanel(panel)).toBe(true);
      expect(mobileTabFor({ bottom: panel, libraryOpen: false })).toBe('more');
    }
    // Every panel that has no tab is offered in the More sheet; the three tab panels are not.
    expect(MOBILE_MORE_PANELS).not.toContain('editor');
    expect(MOBILE_MORE_PANELS).not.toContain('mixer');
    expect(MOBILE_MORE_PANELS).not.toContain('fx');
    expect(isMorePanel(null)).toBe(false);
    // These retired panels are not offered in the desktop dock or the phone More sheet.
    for (const retired of ['proposals', 'cassettes', 'clips', 'rehearsal']) {
      expect(isMorePanel(retired as never)).toBe(false);
    }
    // The remaining panels stay reachable: three tabs plus the thirteen in More.
    expect([...MOBILE_MORE_PANELS, 'editor', 'mixer', 'fx'].sort()).toEqual(
      ['analysis', 'comments', 'devices', 'editor', 'ensemble', 'flubs', 'fx', 'lyrics', 'mixer', 'pilot', 'problems', 'projects', 'release', 'smart', 'tune', 'versions'].sort(),
    );
  });
});
