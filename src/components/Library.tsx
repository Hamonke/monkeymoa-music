import { useState } from 'react';
import { getTrack, useStore } from '../store';
import { LoopBrowser } from './Loops';
import { useConfig } from '../config';
import { PRESETS, findInstrument, type InstrumentPreset } from '../audio/instruments';
import { whenFactorySamplesReady } from '../audio/factorySamples';
import { CATEGORY_HUE } from '../audio/categories';
import { commands } from '../commands';
import { engine } from '../audio/engine';
import * as I from './Icons';
import { importAudioFlow, importSamplerFlow, importSoundFontFlow } from './ImportUI';
import { openPluginBrowser } from './Plugins';
import { categoryLabel, presetDescription, useT } from '../i18n';
import { libraryGroupId, readCollapsedGroups, toggleCollapsedGroup, writeCollapsedGroups, type CollapsedGroups } from '../ui/libraryGroups';
import './library-groups.css';

export function Library() {
  const project = useStore((s) => s.project);
  const pluginsOn = useConfig((c) => c.features.plugins);
  const selected = getTrack(project, useStore((s) => s.selectedTrackId));
  const t = useT();
  const [view, setView] = useState<'sounds' | 'loops'>('sounds');
  const [collapsedGroups, setCollapsedGroups] = useState<CollapsedGroups>(() => readCollapsedGroups());
  const imported: InstrumentPreset[] = (project.instruments ?? []).map((c) => findInstrument(c.id)!).filter(Boolean);
  const all = [...imported, ...PRESETS];
  const categories = [...new Set(all.map((p) => p.category))];

  const toggleGroup = (category: string) => {
    const next = toggleCollapsedGroup(collapsedGroups, category);
    setCollapsedGroups(next);
    writeCollapsedGroups(next);
  };

  const renderPreset = (p: InstrumentPreset, cat: string) => {
    const active = selected?.instrument === p.id;
    return (
      <button key={p.id} className={`lib-item ${active ? 'active' : ''}`} onClick={() => choose(p)} style={{ '--hue': CATEGORY_HUE[cat] } as React.CSSProperties}>
        <span className="lib-swatch" />
        <span className="lib-text">
          <span className="lib-name">{p.name}</span>
          <span className="lib-desc">{p.category === 'Plugins' ? p.description : p.category === 'Imported' ? `${p.description} · ${p.kind === 'drums' ? t('cat.Drums') : t('imp.instrument')}` : presetDescription(p)}</span>
        </span>
      </button>
    );
  };

  const hear = (trackId: string, p: InstrumentPreset) => {
    const play = () => engine.preview(trackId, p.kind === 'drums' ? 36 : 60, 0.8, 0.6);
    // Factory sampled sounds load asynchronously: wait for their buffers before previewing.
    if (p.factory) void whenFactorySamplesReady().then(play);
    else setTimeout(play, 60);
  };

  const choose = (p: InstrumentPreset) => {
    if (selected && selected.kind === p.kind) {
      commands.update_track({ track_id: selected.id, instrument: p.id });
      hear(selected.id, p);
    } else {
      const { track_id } = commands.add_track({ instrument: p.id }) as { track_id: string };
      useStore.getState().notify(t('lib.newTrack', { name: p.name }));
      hear(track_id, p);
    }
  };

  return (
    <aside className="library">
      <div className="lib-head">
        <div className="lib-title">{t('lib.title')}</div>
        <div className="lib-sub">{selected ? t('lib.track', { name: selected.name }) : t('lib.clickToCreate')}</div>
        <div className="lib-tabs" role="tablist">
          <button role="tab" aria-selected={view === 'sounds'} className={view === 'sounds' ? 'on' : ''} onClick={() => setView('sounds')}>
            {t('loops.tabSounds')}
          </button>
          <button role="tab" aria-selected={view === 'loops'} className={view === 'loops' ? 'on' : ''} onClick={() => setView('loops')}>
            {t('loops.tab')}
          </button>
        </div>
      </div>
      {view === 'loops' ? (
        <div className="lib-scroll">
          <LoopBrowser />
        </div>
      ) : (
        <>
      <div className="lib-import">
        <div className="lib-cat-name">{t('imp.title')}</div>
        <div className="lib-import-grid">
          <button className="mini" onClick={() => importSamplerFlow('instrument')} title={t('imp.samplerHint')}>
            <I.KeysIcon width={13} height={13} /> {t('imp.sampler')}
          </button>
          <button className="mini" onClick={() => importSamplerFlow('drums')} title={t('imp.kitHint')}>
            <I.DrumIcon width={13} height={13} /> {t('imp.kit')}
          </button>
          <button className="mini" onClick={() => importSoundFontFlow()} title={t('imp.sfHint')}>
            <I.Library width={13} height={13} /> SoundFont
          </button>
          <button className="mini" onClick={() => importAudioFlow()} title={t('imp.audioHint')}>
            <I.Wave width={13} height={13} /> {t('imp.audio')}
          </button>
          {pluginsOn && (
            <button className="mini plug-btn" onClick={() => openPluginBrowser('any')} title={t('plug.libHint')}>
            <I.Fx width={13} height={13} /> {t('plug.button')}
          </button>
          )}
        </div>
      </div>
      <div className="lib-scroll">
        {categories.map((cat) => {
          const items = all.filter((p) => p.category === cat);
          const open = !collapsedGroups[cat];
          const listId = libraryGroupId(cat);
          const label = categoryLabel(cat);
          // A selected preset stays visible even when its group is collapsed.
          const active = selected ? items.find((p) => p.id === selected.instrument) : undefined;
          return (
            <section key={cat} className={`lib-cat ${open ? '' : 'collapsed'}`}>
              <button
                type="button"
                className="lib-cat-head"
                style={{ color: CATEGORY_HUE[cat] }}
                aria-expanded={open}
                aria-controls={listId}
                title={t(open ? 'lib.collapse' : 'lib.expand', { name: label, count: items.length })}
                onClick={() => toggleGroup(cat)}
              >
                <span className="lib-cat-chevron" aria-hidden="true">▾</span>
                <span className="lib-cat-label">
                  {cat === 'Drums' ? <I.DrumIcon width={14} height={14} /> : <I.KeysIcon width={14} height={14} />}
                  <span className="lib-cat-label-text">{label}</span>
                </span>
                <span className="lib-cat-count">{items.length}</span>
              </button>
              <div className="lib-cat-list" id={listId} hidden={!open}>
                {items.map((p) => renderPreset(p, cat))}
              </div>
              {!open && active && <div className="lib-cat-pinned">{renderPreset(active, cat)}</div>}
            </section>
          );
        })}
      </div>
      {selected && <div className="lib-foot">{findInstrument(selected.instrument)?.name}</div>}
        </>
      )}
    </aside>
  );
}
