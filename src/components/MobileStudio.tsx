// Phone-first studio: a compact top bar, one full-screen workspace per bottom tab, and a More
// sheet that reaches every remaining panel. It reuses the same panels and store as the desktop;
// the desktop Toolbar, Library sidebar and dock are simply not rendered while this shell is up.
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { useT, type MessageKey } from '../i18n';
import { isLocalStudio, useConfig } from '../config';
import { Lcd, ProjectMenu, rewind, togglePlay, toggleRecord } from './Toolbar';
import { Arrangement } from './Arrangement';
import { Library } from './Library';
import { Editor } from './Editor';
import { Mixer } from './Mixer';
import { Effects } from './Effects';
import { PanelBody } from './PanelBody';
import { useMic } from '../recording';
import { commands } from '../commands';
import * as I from './Icons';
import brandIcon from '../assets/brand-icon.svg';
import { MOBILE_MORE_PANELS, MOBILE_TABS, isMorePanel, mobileTabFor, type MobileMorePanel, type MobileTab } from '../ui/mobile';

const TAB_LABEL: Record<MobileTab, MessageKey> = {
  song: 'mob.tab.song',
  sounds: 'mob.tab.sounds',
  edit: 'mob.tab.edit',
  mix: 'mob.tab.mix',
  fx: 'mob.tab.fx',
  more: 'mob.tab.more',
};

const MORE_LABEL: Record<MobileMorePanel, MessageKey | 'Vocal Tune'> = {
  smart: 'mob.smart',
  analysis: 'an.tab',
  tune: 'Vocal Tune',
  problems: 'lint.tab',
  lyrics: 'ly.tab',
  comments: 'cm.tab',
  versions: 'ver.tab',
  projects: 'st.tab',
  devices: 'dv.tab',
  flubs: 'fl.tab',
  pilot: 'pi.title',
  ensemble: 'en.tab',
  release: 'rel.tab',
};

function TabGlyph({ tab }: { tab: MobileTab }) {
  const p = { width: 21, height: 21 };
  switch (tab) {
    case 'song':
      return <I.Wave {...p} />;
    case 'sounds':
      return <I.Library {...p} />;
    case 'edit':
      return <I.PianoRoll {...p} />;
    case 'mix':
      return <I.Mixer {...p} />;
    case 'fx':
      return <I.Fx {...p} />;
    default:
      return <I.Menu {...p} />;
  }
}

/** Song tab: the arrangement plus one obvious touch-friendly way to create a region. */
function SongScreen() {
  const t = useT();
  const tracks = useStore((s) => s.project.tracks);
  const selectedTrackId = useStore((s) => s.selectedTrackId);
  const target = tracks.find((x) => x.id === selectedTrackId && (x.kind === 'instrument' || x.kind === 'drums')) ?? tracks.find((x) => x.kind === 'instrument' || x.kind === 'drums');
  const addRegion = () => {
    if (!target) return;
    const st = useStore.getState();
    const end = st.project.regions.filter((r) => r.trackId === target.id).reduce((m, r) => Math.max(m, r.start + r.length), 0);
    try {
      commands.add_region({ track_id: target.id, start_bar: end / 4 + 1, length_bars: 2 });
      st.set({ bottom: 'editor', libraryOpen: false });
    } catch (e) {
      st.notify((e as Error).message);
    }
  };
  return (
    <div className="m-view m-song-view">
      <div className="m-song-bar">
        <button className="m-region-add" onClick={addRegion} disabled={!target} title={target ? t('mob.newRegionHint') : t('mob.noTrack')}>
          <I.Plus width={14} height={14} /> {t('mob.newRegion')}
        </button>
        <span className="m-song-hint">{target ? t('mob.regionHint') : t('mob.noTrackShort')}</span>
      </div>
      <div className="m-song-arr">
        <Arrangement />
      </div>
    </div>
  );
}

/** Edit tab with a phone-friendly way back to Song when no region is selected yet. */
function EditScreen() {
  const t = useT();
  const hasRegion = useStore((s) => s.selectedRegionId !== null && s.project.regions.some((r) => r.id === s.selectedRegionId));
  if (!hasRegion) {
    return (
      <div className="panel-empty m-edit-empty">
        <I.PianoRoll width={30} height={30} />
        <p>{t('mob.editEmpty')}</p>
        <button className="btn" onClick={() => useStore.getState().set({ bottom: null, libraryOpen: false })}>
          {t('mob.goSong')}
        </button>
      </div>
    );
  }
  return (
    <div className="m-view m-edit-view">
      <Editor />
    </div>
  );
}

export function MobileStudio() {
  const s = useStore();
  const t = useT();
  const localOnly = useConfig(isLocalStudio);
  const micBusy = useMic((m) => m.state === 'recording' || m.state === 'countin');
  const [moreOpen, setMoreOpen] = useState(false);
  const baseTab = mobileTabFor(s);
  const active: MobileTab = moreOpen ? 'more' : baseTab;

  // The desktop dock defaults to Smart Controls. A phone visit should start on Song instead.
  useEffect(() => {
    const st = useStore.getState();
    if (st.bottom === 'smart' && st.libraryOpen) st.set({ bottom: null, libraryOpen: false });
  }, []);

  // A local-only instance never shows the hidden Ensemble/Release panels, even on resize.
  useEffect(() => {
    const st = useStore.getState();
    if (localOnly && (st.bottom === 'ensemble' || st.bottom === 'release')) st.set({ bottom: null, libraryOpen: false });
  }, [localOnly, s.bottom]);

  const tab = (next: MobileTab) => {
    setMoreOpen(false);
    if (next === 'more') {
      setMoreOpen(true);
      return;
    }
    if (next === 'song') s.set({ bottom: null, libraryOpen: false });
    else if (next === 'sounds') s.set({ bottom: null, libraryOpen: true });
    else s.set({ bottom: next === 'edit' ? 'editor' : next === 'mix' ? 'mixer' : 'fx', libraryOpen: false });
  };

  const morePanels = MOBILE_MORE_PANELS.filter((p) => !localOnly || (p !== 'ensemble' && p !== 'release'));
  const moreLabel = (p: MobileMorePanel) => {
    const label = MORE_LABEL[p];
    return label === 'Vocal Tune' ? label : t(label);
  };
  const panelTitle = s.bottom && isMorePanel(s.bottom) ? moreLabel(s.bottom) : t('mob.moreTitle');

  return (
    <div className="mobile-studio" data-layout="mobile">
      <header className="m-top">
        <div className="m-top-row">
          <div className="brand m-brand">
            <img className="brand-mark" src={brandIcon} alt="MonkeyMoa Studio" width={30} height={30} />
            <input
              className="project-name"
              aria-label={t('menu.title')}
              value={s.project.name}
              onChange={(e) => s.commit((d) => void (d.name = e.target.value), { history: false })}
            />
          </div>
          <div className="m-top-actions">
            <button
              className="m-icon-btn"
              onClick={() => s.undo()}
              disabled={!s.past.length && !s.activeTransaction}
              aria-label={t('tb.undo')}
              title={s.past.length ? t('tb.undoLabel', { label: s.past[s.past.length - 1].label, n: s.past[s.past.length - 1].commands }) : t('tb.undo')}
            >
              <I.Undo width={19} height={19} />
            </button>
            <button className="m-icon-btn" onClick={() => s.redo()} disabled={!s.future.length} aria-label={t('tb.redo')} title={t('tb.redo')}>
              <I.Redo width={19} height={19} />
            </button>
            <button
              className={`m-icon-btn ${s.keyboardOpen ? 'on' : ''}`}
              onClick={() => s.set({ keyboardOpen: !s.keyboardOpen })}
              aria-label={t('tb.typing')}
              aria-pressed={s.keyboardOpen}
              title={t('tb.typing')}
            >
              <I.Keyboard width={19} height={19} />
            </button>
            <ProjectMenu />
          </div>
        </div>
        <div className="m-transport-row">
          <div className="m-transport">
            <button className="m-tbtn" onClick={rewind} aria-label={t('tb.toStart')} title={t('tb.toStart')}>
              <I.ToStart width={19} height={19} />
            </button>
            <button className={`m-tbtn t-play m-play ${s.isPlaying ? 'on' : ''}`} onClick={togglePlay} aria-label={t('tb.play')} title={t('tb.play')}>
              {s.isPlaying ? <I.Pause width={21} height={21} /> : <I.Play width={21} height={21} />}
            </button>
            <button
              className={`m-tbtn m-rec ${s.isRecording || micBusy ? 'on' : ''}`}
              onClick={toggleRecord}
              aria-label={t('tb.record')}
              title={t('tb.record')}
            >
              <I.Record width={19} height={19} />
            </button>
          </div>
          <Lcd />
        </div>
      </header>

      <main className="m-content">
        {baseTab === 'song' && <SongScreen />}
        {baseTab === 'sounds' && (
          <div className="m-view m-sounds-view">
            <Library />
          </div>
        )}
        {baseTab === 'edit' && <EditScreen />}
        {baseTab === 'mix' && (
          <div className="m-view m-mix-view">
            <Mixer />
          </div>
        )}
        {baseTab === 'fx' && (
          <div className="m-view m-fx-view">
            <Effects />
          </div>
        )}
        {baseTab === 'more' && (
          <div className="m-view m-more-view">
            <div className="m-panel-head">
              <button className="m-panel-back" onClick={() => setMoreOpen(true)}>
                <span aria-hidden>‹</span> {t('mob.tab.more')}
              </button>
              <span className="m-panel-title">{panelTitle}</span>
              <span className="m-panel-head-space" />
            </div>
            <div className="m-panel-body">
              <PanelBody panel={s.bottom} localOnly={localOnly} />
            </div>
          </div>
        )}
      </main>

      <nav className="m-tabbar" role="tablist" aria-label={t('mob.views')}>
        {MOBILE_TABS.map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={active === id}
            className={`m-tab ${active === id ? 'on' : ''}`}
            onClick={() => tab(id)}
            title={t(TAB_LABEL[id])}
          >
            <TabGlyph tab={id} />
            <span>{t(TAB_LABEL[id])}</span>
          </button>
        ))}
      </nav>

      {moreOpen && (
        <div className="m-sheet-scrim" onPointerDown={(e) => e.target === e.currentTarget && setMoreOpen(false)}>
          <div className="m-sheet" role="dialog" aria-modal="true" aria-label={t('mob.moreTitle')}>
            <div className="m-sheet-grip" aria-hidden />
            <div className="m-sheet-head">
              <div>
                <div className="lib-title">{t('mob.moreTitle')}</div>
                <div className="lib-sub">{t('mob.moreSub')}</div>
              </div>
              <button className="icon-btn m-sheet-close" onClick={() => setMoreOpen(false)} aria-label={t('about.close')}>
                <I.Close width={18} height={18} />
              </button>
            </div>
            <div className="m-sheet-grid">
              {morePanels.map((p) => (
                <button
                  key={p}
                  className={`m-sheet-item ${s.bottom === p ? 'on' : ''}`}
                  onClick={() => {
                    s.set({ bottom: p, libraryOpen: false });
                    setMoreOpen(false);
                  }}
                >
                  {moreLabel(p)}
                </button>
              ))}
            </div>
            <div className="m-sheet-foot">
              <span>
                {Math.round(s.project.bpm)} BPM · {s.project.key} · {s.project.tracks.length} {s.project.tracks.length === 1 ? 'track' : 'tracks'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
