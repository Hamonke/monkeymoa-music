// Phone-first studio layout: the viewport test, the bottom-tab model and the "More" panels.
// Pure helpers are unit-tested; useMobileLayout keeps the React shell in step with CSS.
import { useEffect, useState } from 'react';
import type { BottomPanel } from '../types';

/** Matches the CSS media query used in styles.css (portrait phones and phones in landscape). */
export const MOBILE_QUERY = '(max-width: 760px), (max-width: 1000px) and (max-height: 480px)';

/** Pure viewport test, kept in step with MOBILE_QUERY. 844×390 (phone landscape) counts as mobile. */
export const isMobileSize = (width: number, height: number) => width <= 760 || (width <= 1000 && height <= 480);

export const MOBILE_TABS = ['song', 'sounds', 'edit', 'mix', 'fx', 'more'] as const;
export type MobileTab = (typeof MOBILE_TABS)[number];

/** Panels that do not own a bottom tab: listed in the More sheet, full-screen when picked. */
export const MOBILE_MORE_PANELS = [
  'smart',
  'analysis',
  'problems',
  'lyrics',
  'comments',
  'versions',
  'projects',
  'proposals',
  'cassettes',
  'devices',
  'clips',
  'rehearsal',
  'flubs',
  'pilot',
  'ensemble',
  'release',
] as const;
export type MobileMorePanel = (typeof MOBILE_MORE_PANELS)[number];

export const isMorePanel = (panel: BottomPanel): panel is MobileMorePanel => panel !== null && (MOBILE_MORE_PANELS as readonly string[]).includes(panel);

/** Which tab is showing, given the same store flags the desktop dock uses (bottom + libraryOpen). */
export function mobileTabFor(view: { bottom: BottomPanel; libraryOpen: boolean }): MobileTab {
  if (view.bottom === 'editor') return 'edit';
  if (view.bottom === 'mixer') return 'mix';
  if (view.bottom === 'fx') return 'fx';
  if (view.bottom) return 'more';
  return view.libraryOpen ? 'sounds' : 'song';
}

/** Is this browser window a phone layout right now? (CSS width is the source of truth.) */
export function isMobileNow(): boolean {
  if (typeof window === 'undefined') return false;
  const media = typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches;
  // Some mobile emulators report a surprising innerWidth; the document element is the CSS layout width.
  const widths = [window.innerWidth, document.documentElement?.clientWidth].filter((x): x is number => typeof x === 'number' && x > 0);
  const width = widths.length ? Math.min(...widths) : Infinity;
  const height = window.innerHeight || window.screen?.height || Infinity;
  return media || isMobileSize(width, height);
}

/** Re-render when the viewport crosses the phone breakpoint or rotates. */
export function useMobileLayout(): boolean {
  const [mobile, setMobile] = useState(isMobileNow);
  useEffect(() => {
    const update = () => setMobile(isMobileNow());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia(MOBILE_QUERY) : null;
    mq?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
      mq?.removeEventListener?.('change', update);
    };
  }, []);
  return mobile;
}
