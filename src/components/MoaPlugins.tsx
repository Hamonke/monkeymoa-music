// MonkeyMoa Plugin Suite — the built-in effect rack shown in the Effects panel. Local DSP only:
// no catalog, no network, no account. Slots live in TrackFx.moa (saved, undone, rendered).
import { useRef, useState, type CSSProperties } from 'react';
import type { MoaPluginSlot, Track } from '../types';
import { useStore } from '../store';
import { normalizeFx } from '../audio/fx';
import { MOA_PLUGINS, defaultMoaParams, moaPlugin, newMoaSlot, normalizeMoaSlots, type MoaParamDef, type MoaPluginDef } from '../moaPlugins';
import * as I from './Icons';

/** Mutate a track's MonkeyMoa slot list through the store (project copy → undo history → live audio). */
function changeMoa(trackId: string, fn: (slots: MoaPluginSlot[]) => MoaPluginSlot[], history = true) {
  useStore.getState().commit(
    (d) => {
      const t = d.tracks.find((x) => x.id === trackId);
      if (!t) return;
      t.fx = normalizeFx(t.fx);
      t.fx.moa = normalizeMoaSlots(fn(t.fx.moa ?? []));
    },
    { history },
  );
}

function ParamControl({
  p,
  value,
  onValue,
  onGesture,
}: {
  p: MoaParamDef;
  value: number;
  onValue: (paramId: string, v: number, history?: boolean) => void;
  onGesture: () => void;
}) {
  const kbd = useRef(false);
  if (p.options) {
    const known = p.options.some((o) => o.value === value) ? value : p.default;
    return (
      <label className="moa-param moa-param-select" title={p.hint}>
        <span className="moa-param-label">{p.label}</span>
        <select value={String(known)} onChange={(e) => onValue(p.id, Number(e.target.value), true)} aria-label={p.label}>
          {p.options.map((o) => (
            <option key={o.value} value={String(o.value)}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const ratio = p.max / p.min;
  const toSlider = (v: number) => (p.log ? (1000 * Math.log(Math.max(p.min, v) / p.min)) / Math.log(ratio) : v);
  const fromSlider = (v: number) => (p.log ? p.min * Math.pow(ratio, v / 1000) : v);
  const step = p.log ? 1 : (p.step ?? (p.max - p.min) / 200);
  return (
    <label className="moa-param" title={p.hint}>
      <span className="moa-param-label">
        <span>{p.label}</span>
        <span className="moa-param-value">{p.format ? p.format(value) : value.toFixed(2)}</span>
      </span>
      <input
        type="range"
        min={p.log ? 0 : p.min}
        max={p.log ? 1000 : p.max}
        step={step}
        value={toSlider(value)}
        aria-label={p.label}
        aria-valuetext={p.format ? p.format(value) : undefined}
        onPointerDown={onGesture}
        onChange={(e) => {
          const hist = kbd.current;
          kbd.current = false;
          onValue(p.id, fromSlider(Number(e.target.value)), hist);
        }}
        onKeyDown={(e) => {
          if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End' || e.key === 'PageUp' || e.key === 'PageDown') kbd.current = true;
        }}
        onDoubleClick={() => onValue(p.id, p.default, true)}
      />
    </label>
  );
}

function MoaSlotCard({ trackId, slot, def, index }: { trackId: string; slot: MoaPluginSlot; def?: MoaPluginDef; index: number }) {
  const name = def?.name ?? slot.pluginId;
  const toggle = () => changeMoa(trackId, (list) => list.map((s) => (s.id === slot.id ? { ...s, on: !s.on } : s)));
  const remove = () => changeMoa(trackId, (list) => list.filter((s) => s.id !== slot.id));
  const reset = () => changeMoa(trackId, (list) => list.map((s) => (s.id === slot.id ? { ...s, params: defaultMoaParams(s.pluginId) } : s)));
  const setParam = (paramId: string, v: number, history = false) =>
    changeMoa(
      trackId,
      (list) => list.map((s) => (s.id === slot.id ? { ...s, params: { ...s.params, [paramId]: v } } : s)),
      history,
    );
  const gesture = () => useStore.getState().checkpoint('MonkeyMoa plugin');
  return (
    <div
      className={`moa-plugin ${slot.on ? 'on' : ''} ${def ? '' : 'missing'}`}
      style={{ '--moa': def?.color ?? '#94a3b8' } as CSSProperties}
      data-plugin={slot.pluginId}
    >
      <div className="moa-plugin-head">
        <button className={`fx-power ${slot.on ? 'on' : ''}`} onClick={toggle} aria-pressed={slot.on} aria-label={`${slot.on ? 'Bypass' : 'Enable'} ${name}`} title={slot.on ? 'Bypass' : 'Enable'}>
          <span className="dot" />
        </button>
        <span className="moa-plugin-index" title="Position in the chain">
          {index + 1}
        </span>
        <span className="moa-plugin-name">{name}</span>
        {def && <span className="moa-plugin-family">{def.family}</span>}
        {!slot.on && <span className="moa-plugin-state">Bypassed</span>}
        <span className="moa-plugin-spacer" />
        {def && (
          <button className="mini" onClick={reset} title="Reset every control to its default">
            Reset
          </button>
        )}
        <button className="mini danger" onClick={remove} aria-label={`Remove ${name}`} title="Remove plugin">
          <I.Close width={12} height={12} />
        </button>
      </div>
      {def ? (
        <>
          <div className="moa-plugin-desc">
            <span className="moa-plugin-inspired">Inspired by {def.inspiredBy}</span>
            {' '}
            {def.description}
          </div>
          <div className="moa-params">
            {def.params.map((p) => (
              <ParamControl key={p.id} p={p} value={slot.params[p.id] ?? p.default} onValue={setParam} onGesture={gesture} />
            ))}
          </div>
          {def.note && <div className="moa-plugin-note">{def.note}</div>}
        </>
      ) : (
        <div className="moa-plugin-desc">This plugin isn’t built into this version. Its settings are kept, but it is left out of the audio path.</div>
      )}
    </div>
  );
}

/** The "MonkeyMoa plugins" rack at the bottom of a track's Effects panel. */
export function MoaPluginRack({ track }: { track: Track }) {
  const [pick, setPick] = useState(MOA_PLUGINS[0].id);
  const slots = normalizeFx(track.fx).moa ?? [];
  const def = moaPlugin(pick);
  const add = () => changeMoa(track.id, (list) => [...list, newMoaSlot(pick)]);
  const active = slots.filter((s) => s.on).length;
  return (
    <div className={`fx-unit moa-rack ${slots.length ? 'on' : ''}`}>
      <div className="fx-unit-head moa-rack-head">
        <span className="moa-logo" aria-hidden="true">
          MM
        </span>
        <span className="fx-unit-title">MonkeyMoa plugins</span>
        <span className="moa-rack-tag">{slots.length ? `${active} of ${slots.length} active` : 'Built in · offline · account-free'}</span>
      </div>
      <p className="moa-rack-desc">
        The studio staples, built right in. Pitch, glue, rhythm, space and tone — every control is editable, saved in the project and heard in WAV exports. No catalog, no downloads.
      </p>
      <div className="moa-add">
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Choose a MonkeyMoa plugin to add">
          {MOA_PLUGINS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — inspired by {p.inspiredBy}
            </option>
          ))}
        </select>
        <button className="mini moa-add-btn" onClick={add}>
          <I.Plus width={12} height={12} /> Add plugin
        </button>
      </div>
      {def && <div className="moa-add-desc">{def.description}</div>}
      {!slots.length && (
        <div className="moa-empty">
          No MonkeyMoa plugins on this track yet. Choose one above and press “Add plugin”: its controls appear here and its effect is saved with the project.
        </div>
      )}
      <div className="moa-list">
        {slots.map((s, i) => (
          <MoaSlotCard key={s.id} trackId={track.id} slot={s} def={moaPlugin(s.pluginId)} index={i} />
        ))}
      </div>
    </div>
  );
}
