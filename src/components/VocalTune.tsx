// Vocal Tune: manual, per-note pitch correction for an audio clip. Detection runs in the analysis
// worker; the offset of every note lives on AudioClip.vocalTune, so edits undo, save and render.
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useStore } from '../store';
import { ensureSamples, getBuffer, useSamples } from '../audio/samples';
import { channelsOf, pitchTrackInWorker } from '../analysis/client';
import { clampVocalShift, midiNoteName, VOCAL_TUNE_MAX_SEMITONES, vocalTuneFromTracked } from '../audio/vocalTune';
import type { VocalTuneNote } from '../types';
import * as I from './Icons';
import './VocalTune.css';

const RULER_H = 22;
const LABEL_W = 46;
const NOTE_MIN_W = 124;
const MAX_SHIFT = VOCAL_TUNE_MAX_SEMITONES;

const shiftOf = (note: VocalTuneNote) => clampVocalShift(Number(note.semitones) || 0);
const shiftLabel = (shift: number) => (shift > 0 ? `+${shift}` : shift < 0 ? `−${Math.abs(shift)}` : '0');
const pitchOf = (note: VocalTuneNote) => Math.max(0, Math.min(127, Math.round(Number(note.pitch) || 0)));

function tickLabel(t: number): string {
  return `${Number.isInteger(t) ? t : t < 1 ? +t.toFixed(2) : +t.toFixed(1)}s`;
}

interface RollLayout {
  high: number;
  low: number;
  pps: number;
  stageW: number;
  rows: { pitch: number; index: number; sharp: boolean }[];
  ticks: { left: number; label: string }[];
  duration: number;
}

function rollLayout(notes: VocalTuneNote[], sourceDuration: number, availableWidth: number): RollLayout {
  const ends = notes.map((n) => Math.max(0, Number(n.start) || 0) + Math.max(0, Number(n.duration) || 0));
  const duration = Math.max(0.5, sourceDuration, ...ends);
  // Keep blocks readable on short takes and scroll horizontally on long ones.
  const pps = Math.max(34, Math.min(120, 960 / duration));
  // Fill the dock when the timeline fits; grow and scroll horizontally when it doesn't.
  const filled = availableWidth > 0 ? availableWidth - LABEL_W : 620;
  const stageW = Math.max(320, filled, Math.ceil(duration * pps) + 24);
  const used = notes.flatMap((n) => {
    const base = pitchOf(n);
    const target = Math.max(0, Math.min(127, base + shiftOf(n)));
    return [base, target];
  });
  // Rows are the pitches actually in use (plus a little context for a single-note take), so a
  // typical phrase fits the dock without scrolling. Larger ranges scroll inside the roll.
  let low = Math.max(0, Math.min(...used));
  let high = Math.min(127, Math.max(...used));
  while (high - low + 1 < 6) {
    if (low > 0) low -= 1;
    if (high < 127 && high - low + 1 < 6) high += 1;
    else if (low === 0 && high < 127) high += 1;
  }
  const rows: RollLayout['rows'] = [];
  for (let p = high; p >= low; p--) {
    const pc = ((p % 12) + 12) % 12;
    rows.push({ pitch: p, index: high - p, sharp: pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10 });
  }
  const steps = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  const step = steps.find((s) => s >= duration / 8) ?? 900;
  const ticks: RollLayout['ticks'] = [];
  for (let t = 0; t <= duration + 1e-6; t += step) {
    ticks.push({ left: t * pps, label: tickLabel(+t.toFixed(4)) });
  }
  return { high, low, pps, stageW, rows, ticks, duration };
}

function EmptyGuide({ kind }: { kind: 'none' | 'midi' }) {
  return (
    <section className="vocal-tune vocal-tune-empty" aria-label="Vocal Tune">
      <div className="vt-empty-icon" aria-hidden>
        <I.Mic width={26} height={26} />
      </div>
      <h2>Vocal Tune</h2>
      <p>
        {kind === 'midi'
          ? 'This region holds MIDI notes, not audio. Select an audio clip in the arrangement to tune it.'
          : 'Select an audio clip in the arrangement to start tuning. Click an audio region on the timeline, then come back to Vocal Tune.'}
      </p>
      <p className="vt-empty-sub">Vocal Tune detects the sung notes in your audio, shows them on a piano roll, and lets you nudge each note up or down — no lyrics needed.</p>
    </section>
  );
}

export function VocalTune() {
  const selected = useStore((s) => s.selectedRegionId);
  const region = useStore((s) => s.project.regions.find((r) => r.id === s.selectedRegionId) ?? null);
  if (!region || region.id !== selected) return <EmptyGuide kind="none" />;
  if (!region.audio) return <EmptyGuide kind="midi" />;
  return <VocalTuneEditor key={`${region.id}:${region.audio.sampleId}`} regionId={region.id} />;
}

function VocalTuneEditor({ regionId }: { regionId: string }) {
  const region = useStore((s) => s.project.regions.find((r) => r.id === regionId));
  const commit = useStore((s) => s.commit);
  const trackColor = useStore((s) => s.project.tracks.find((t) => t.id === region?.trackId)?.color) ?? 'var(--accent)';
  const clip = region?.audio;
  const sampleId = clip?.sampleId ?? '';
  const info = useSamples((s) => (sampleId ? s.info[sampleId] : undefined));
  const missing = useSamples((s) => (sampleId ? !!s.missing[sampleId] : false));
  const notes = clip?.vocalTune ?? [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [rollWidth, setRollWidth] = useState(0);
  const busyRef = useRef(false);
  const requestRef = useRef(0);
  const rollRef = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const selectedLook = selected !== null ? notes[selected] : undefined;

  const analyze = useCallback(
    async (reanalyze: boolean) => {
      if (busyRef.current) return;
      const before = useStore.getState().project.regions.find((r) => r.id === regionId)?.audio;
      if (!before) return;
      if (!reanalyze && before.vocalTune !== undefined) return;
      const sourceId = before.sampleId;
      busyRef.current = true;
      const token = ++requestRef.current;
      setBusy(true);
      setError(null);
      try {
        let buffer = getBuffer(sourceId);
        if (!buffer) {
          await ensureSamples([sourceId]);
          buffer = getBuffer(sourceId);
        }
        if (!buffer) throw new Error("This clip's audio isn't loaded. Open the project's .openband bundle (with its samples) and try again.");
        // A copy goes to the worker: the sample buffer stays intact for playback.
        const tracked = await pitchTrackInWorker(channelsOf(buffer), buffer.sampleRate);
        if (token !== requestRef.current) return;
        const after = useStore.getState().project.regions.find((r) => r.id === regionId)?.audio;
        if (!after || after.sampleId !== sourceId) return;
        if (!reanalyze && after.vocalTune !== undefined) return;
        const detected = vocalTuneFromTracked(tracked, buffer.duration, reanalyze ? after.vocalTune : undefined);
        // Re-analyzing the very same take keeps its pitch edits; don't add an empty undo step.
        if (reanalyze && after.vocalTune !== undefined && JSON.stringify(after.vocalTune) === JSON.stringify(detected)) return;
        // The first detection is automatic metadata (not a user edit); explicit re-analysis is undoable.
        useStore.getState().commit(
          (draft) => {
            const r = draft.regions.find((x) => x.id === regionId);
            if (!r?.audio || r.audio.sampleId !== sourceId) return;
            if (!reanalyze && r.audio.vocalTune !== undefined) return;
            r.audio.vocalTune = detected;
          },
          { history: reanalyze, label: reanalyze ? 'Re-analyze vocal tune' : 'Detect vocal tune notes' },
        );
        setSelected(null);
      } catch (e) {
        if (token === requestRef.current) setError(e instanceof Error && e.message ? e.message : 'Could not analyze this clip. Please try again.');
      } finally {
        if (token === requestRef.current) {
          busyRef.current = false;
          setBusy(false);
        }
      }
    },
    [regionId],
  );

  // First visit to a clip: detect its notes without asking. Stored vocalTune (including an empty
  // list) means it was already analyzed, so opening the panel again is instant.
  const autoAnalyze = !!clip && clip.vocalTune === undefined;
  useEffect(() => {
    if (autoAnalyze) void analyze(false);
  }, [autoAnalyze, analyze, sampleId]);
  useEffect(() => {
    setSelected((i) => (i !== null && i >= notes.length ? null : i));
  }, [notes.length]);

  const hasLayout = notes.length > 0;
  useEffect(() => {
    const el = rollRef.current;
    if (!el || !hasLayout) return;
    const measure = () => setRollWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasLayout]);
  // Bring the notes into view when the lane is taller than the roll (a wide vocal range).
  useEffect(() => {
    const el = rollRef.current;
    if (!el || !hasLayout || selected !== null) return;
    const blocks = el.querySelectorAll<HTMLElement>('.vt-note');
    const mid = blocks[Math.floor(blocks.length / 2)];
    if (mid) el.scrollTop = Math.max(0, mid.offsetTop - el.clientHeight / 2 + mid.offsetHeight / 2);
    // Only on a new clip / new analysis, not when the user browses the roll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionId, notes.length, hasLayout]);
  // Keep the selected note in view when arrow keys or a large offset move it to another octave.
  useEffect(() => {
    const roll = rollRef.current;
    if (!roll || selected === null || !selectedLook) return;
    const block = roll.querySelector<HTMLElement>(`.vt-note[data-note-index="${selected}"]`);
    if (!block) return;
    const top = block.offsetTop;
    const bottom = top + block.offsetHeight;
    if (top < roll.scrollTop + RULER_H) roll.scrollTop = Math.max(0, top - RULER_H - 4);
    else if (bottom > roll.scrollTop + roll.clientHeight) roll.scrollTop = bottom - roll.clientHeight + 4;
  }, [selected, selectedLook?.pitch, selectedLook?.semitones, notes.length]);

  if (!region || !clip) return <EmptyGuide kind="none" />;

  const shiftBy = (index: number, delta: number) => {
    const cur = useStore.getState().project.regions.find((r) => r.id === regionId)?.audio?.vocalTune?.[index];
    if (!cur) return;
    const next = clampVocalShift(shiftOf(cur) + delta);
    setSelected(index);
    if (next === shiftOf(cur)) return;
    commit(
      (draft) => {
        const n = draft.regions.find((r) => r.id === regionId)?.audio?.vocalTune?.[index];
        if (n) n.semitones = next;
      },
      { label: delta > 0 ? 'Vocal Tune: pitch note up' : 'Vocal Tune: pitch note down' },
    );
  };

  const resetNote = (index: number) => {
    const cur = useStore.getState().project.regions.find((r) => r.id === regionId)?.audio?.vocalTune?.[index];
    if (!cur || shiftOf(cur) === 0) return;
    commit(
      (draft) => {
        const n = draft.regions.find((r) => r.id === regionId)?.audio?.vocalTune?.[index];
        if (n) n.semitones = 0;
      },
      { label: 'Vocal Tune: reset note pitch' },
    );
  };

  const resetAll = () => {
    const cur = useStore.getState().project.regions.find((r) => r.id === regionId)?.audio?.vocalTune;
    if (!cur || !cur.some((n) => shiftOf(n) !== 0)) return;
    commit(
      (draft) => {
        const list = draft.regions.find((r) => r.id === regionId)?.audio?.vocalTune;
        if (list) for (const n of list) n.semitones = 0;
      },
      { label: 'Vocal Tune: reset all pitches' },
    );
  };

  const shiftedCount = notes.reduce((c, n) => c + (shiftOf(n) !== 0 ? 1 : 0), 0);
  const sourceDuration = Math.max(0, info?.duration ?? 0);
  const layout = notes.length ? rollLayout(notes, sourceDuration, rollWidth) : null;
  const selectedNote = selected !== null ? notes[selected] : undefined;
  const selectedShift = selectedNote ? shiftOf(selectedNote) : 0;

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (busy) return;
    const focusedNote = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('.vt-note') : null;
    const target = focusedNote ? Number(focusedNote.dataset.noteIndex) : selected;
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && target !== null && Number.isInteger(target) && notes[target]) {
      e.preventDefault();
      e.stopPropagation();
      shiftBy(target, e.key === 'ArrowUp' ? 1 : -1);
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && notes.length) {
      e.preventDefault();
      e.stopPropagation();
      const step = e.key === 'ArrowRight' ? 1 : -1;
      setSelected((prev) => {
        if (prev === null) return step > 0 ? 0 : notes.length - 1;
        return (prev + step + notes.length) % notes.length;
      });
    }
  };

  return (
    <section
      className="vocal-tune"
      aria-label="Vocal Tune"
      style={{ '--vt-track': trackColor } as CSSProperties}
    >
      <header className="vt-head">
        <div className="vt-heading">
          <div className="vt-title-row">
            <span className="vt-kicker">
              <I.Mic width={12} height={12} /> Vocal Tune
            </span>
            <span className="vt-title-sep" aria-hidden>
              /
            </span>
            <h2 className="vt-title" title={region.name}>
              {region.name || info?.name || 'Audio clip'}
            </h2>
          </div>
          <div className="vt-meta">
            <span className="vt-meta-name" title={info?.name ?? clip.sampleId}>
              {info?.name ?? clip.sampleId}
            </span>
            <span className="vt-meta-dot" aria-hidden>
              ·
            </span>
            <span>{layout ? `${layout.duration.toFixed(2)} s` : sourceDuration ? `${sourceDuration.toFixed(2)} s` : '—'}</span>
            <span className="vt-meta-dot" aria-hidden>
              ·
            </span>
            <span>
              {notes.length} {notes.length === 1 ? 'note' : 'notes'}
            </span>
            {shiftedCount > 0 && (
              <>
                <span className="vt-meta-dot" aria-hidden>
                  ·
                </span>
                <span className="vt-shift-count">
                  {shiftedCount} shifted
                </span>
              </>
            )}
          </div>
        </div>
        <div className="vt-actions">
          <button
            type="button"
            className="mini vt-action"
            onClick={() => void analyze(true)}
            disabled={busy}
            title="Detect the notes again (keeps offsets for notes that still match)"
          >
            {busy ? 'Listening…' : 'Re-analyze'}
          </button>
          <button
            type="button"
            className="mini vt-action"
            onClick={resetAll}
            disabled={busy || shiftedCount === 0}
            title="Set every note's pitch offset back to 0"
          >
            Reset all
          </button>
        </div>
      </header>

      {error && (
        <div className="vt-alert" role="alert">
          <span aria-hidden>!</span>
          <span>{error}</span>
        </div>
      )}
      {missing && !error && (
        <div className="vt-alert" role="status">
          <span aria-hidden>!</span>
          <span>The source sample is missing from this browser. Open the project&apos;s .openband bundle to restore its audio.</span>
        </div>
      )}

      {!layout ? (
        busy || (autoAnalyze && !error) ? (
          <div className="vt-state" role="status" aria-live="polite">
            <span className="vt-spinner" aria-hidden />
            <strong>Listening for notes…</strong>
            <p>Finding pitch and note boundaries in the source audio. Lyrics are not needed.</p>
          </div>
        ) : error ? (
          <div className="vt-state" role="status">
            <strong>Couldn&apos;t detect notes</strong>
            <p>Check the message above, then press Re-analyze to try again.</p>
          </div>
        ) : (
          <div className="vt-state" role="status">
            <strong>No clear pitched notes found</strong>
            <p>
              Vocal Tune works best on a single voice, one note at a time. Pick a clearer clip or section, then press Re-analyze.
            </p>
          </div>
        )
      ) : (
        <div
          className="vt-roll"
          ref={rollRef}
          role="group"
          tabIndex={0}
          aria-label="Detected vocal notes on a piano roll. Select a note, then use the Up and Down arrow keys to change its pitch, or Left and Right to choose another note."
          aria-describedby={hintId}
          aria-busy={busy}
          onKeyDown={onKeyDown}
        >
          <div
            className="vt-lane"
            style={{ width: LABEL_W + layout.stageW, height: `calc(${RULER_H}px + var(--vt-row-h) * ${layout.rows.length})` }}
          >
            <div
              className="vt-labels"
              style={{ width: LABEL_W, height: `calc(${RULER_H}px + var(--vt-row-h) * ${layout.rows.length})` }}
              aria-hidden
            >
              <div className="vt-corner">Pitch</div>
              {layout.rows.map((row) => (
                <div
                  key={row.pitch}
                  className="vt-rowlabel"
                  style={{ top: `calc(${RULER_H}px + var(--vt-row-h) * ${row.index})`, height: 'var(--vt-row-h)' }}
                >
                  {midiNoteName(row.pitch)}
                </div>
              ))}
            </div>
            <div
              className="vt-stage"
              style={{ width: layout.stageW, height: `calc(${RULER_H}px + var(--vt-row-h) * ${layout.rows.length})` }}
            >
              <div className="vt-ruler" aria-hidden>
                {layout.ticks.map((tick) => (
                  <span key={tick.left} className="vt-tick" style={{ left: tick.left }}>
                    {tick.label}
                  </span>
                ))}
              </div>
              {layout.rows.map((row) => (
                <div
                  key={row.pitch}
                  className={`vt-row${row.sharp ? ' sharp' : ''}`}
                  style={{ top: `calc(${RULER_H}px + var(--vt-row-h) * ${row.index})`, height: 'var(--vt-row-h)' }}
                  aria-hidden
                />
              ))}
              {layout.ticks.slice(1).map((tick) => (
                <div key={`g${tick.left}`} className="vt-gridline" style={{ left: tick.left }} aria-hidden />
              ))}
              {notes.map((note, index) => {
                const base = pitchOf(note);
                const shift = shiftOf(note);
                const target = Math.max(0, Math.min(127, base + shift));
                const top = `calc(${RULER_H}px + var(--vt-row-h) * ${layout.high - target} + (var(--vt-row-h) - var(--vt-note-h)) / 2)`;
                const left = Math.max(0, Number(note.start) || 0) * layout.pps;
                const width = Math.max(NOTE_MIN_W, Math.max(0.04, Number(note.duration) || 0) * layout.pps);
                const baseName = midiNoteName(base);
                const targetName = midiNoteName(target);
                const isSelected = selected === index;
                return (
                  <div
                    key={index}
                    className={`vt-note${shift !== 0 ? ' shifted' : ''}${isSelected ? ' sel' : ''}`}
                    data-note-index={index}
                    data-midi={target}
                    data-base-midi={base}
                    data-shift={shift}
                    style={{ left, top, width }}
                  >
                    <button
                      type="button"
                      className="vt-step down"
                      onClick={() => shiftBy(index, -1)}
                      disabled={busy || shift <= -MAX_SHIFT}
                      aria-label={`Pitch ${targetName} down one semitone (note ${index + 1})`}
                      title="Pitch down 1 semitone (↓)"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="vt-note-body"
                      aria-pressed={isSelected}
                      onClick={() => setSelected(index)}
                      aria-label={`Select note ${index + 1}: ${targetName}${
                        shift !== 0 ? `, shifted ${shift > 0 ? 'up' : 'down'} ${Math.abs(shift)} semitone${Math.abs(shift) === 1 ? '' : 's'} from ${baseName}` : `, detected at ${baseName}`
                      }, ${Number(note.start || 0).toFixed(2)} seconds`}
                    >
                      <span className="vt-note-name">{targetName}</span>
                      <span className="vt-note-sub">
                        {baseName} {shiftLabel(shift)}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="vt-step up"
                      onClick={() => shiftBy(index, 1)}
                      disabled={busy || shift >= MAX_SHIFT}
                      aria-label={`Pitch ${targetName} up one semitone (note ${index + 1})`}
                      title="Pitch up 1 semitone (↑)"
                    >
                      +
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <footer className="vt-foot">
        {selectedNote ? (
          <div className="vt-foot-left" aria-live="polite">
            <span className="vt-selected-chip">
              <span className="vt-selected-name">{midiNoteName(Math.max(0, Math.min(127, pitchOf(selectedNote) + selectedShift)))}</span>
              <span className="vt-selected-base">
                from {midiNoteName(pitchOf(selectedNote))} · {shiftLabel(selectedShift)} st
              </span>
            </span>
            <button
              type="button"
              className="mini vt-action"
              onClick={() => selected !== null && resetNote(selected)}
              disabled={busy || selectedShift === 0}
              title="Set this note's pitch offset back to 0"
            >
              Reset note
            </button>
            <span className="vt-foot-hint" id={hintId}>
              ↑ / ↓ change pitch · ← / → choose note
            </span>
          </div>
        ) : (
          <div className="vt-foot-left">
            <span className="vt-foot-hint" id={hintId}>
              Use − / + on a note to tune it, or select a note and press ↑ / ↓. Timing and length stay the same.
            </span>
          </div>
        )}
        <span className="vt-limit" title="Maximum pitch offset per note">
          ±{MAX_SHIFT} st
        </span>
      </footer>
    </section>
  );
}
