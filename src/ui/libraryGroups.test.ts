// Library category collapse state: parsing, toggling, persistence and safe group ids.
import { describe, expect, it } from 'vitest';
import { LIBRARY_GROUPS_KEY, libraryGroupId, parseCollapsedGroups, readCollapsedGroups, toggleCollapsedGroup, writeCollapsedGroups, type CollapsedGroups } from './libraryGroups';
import { PRESETS } from '../audio/instruments';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('library group collapse state', () => {
  it('treats missing or malformed saved state as all expanded', () => {
    expect(readCollapsedGroups(null)).toEqual({});
    expect(readCollapsedGroups(memoryStorage())).toEqual({});
    expect(parseCollapsedGroups(null)).toEqual({});
    expect(parseCollapsedGroups('not json')).toEqual({});
    expect(parseCollapsedGroups('[]')).toEqual({});
    expect(parseCollapsedGroups('"Keys"')).toEqual({});
    expect(parseCollapsedGroups('{"Keys":1,"Drums":true,"Synth":false}')).toEqual({ Drums: true });
  });

  it('toggles one category at a time without mutating the previous state', () => {
    const start: CollapsedGroups = {};
    const one = toggleCollapsedGroup(start, 'Keys');
    expect(one).toEqual({ Keys: true });
    expect(start).toEqual({});
    const two = toggleCollapsedGroup(one, 'Guitars');
    expect(two).toEqual({ Keys: true, Guitars: true });
    const back = toggleCollapsedGroup(two, 'Keys');
    expect(back).toEqual({ Guitars: true });
    expect(two).toEqual({ Keys: true, Guitars: true });
  });

  it('round-trips the collapsed categories through localStorage', () => {
    const storage = memoryStorage();
    const state = { 'Pads & Strings': true, 'Brass & Winds': true } as CollapsedGroups;
    writeCollapsedGroups(state, storage);
    expect(storage.data.get(LIBRARY_GROUPS_KEY)).toBeTypeOf('string');
    expect(readCollapsedGroups(storage)).toEqual(state);
    writeCollapsedGroups({}, storage);
    expect(readCollapsedGroups(storage)).toEqual({});
  });

  it('survives storage that throws (private mode / full quota)', () => {
    const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); } };
    expect(readCollapsedGroups(throwing)).toEqual({});
    expect(() => writeCollapsedGroups({ Keys: true }, throwing)).not.toThrow();
  });

  it('gives every real instrument category a unique DOM-safe list id', () => {
    const categories = [...new Set(PRESETS.map((p) => p.category))];
    const ids = categories.map(libraryGroupId);
    expect(new Set(ids).size).toBe(categories.length);
    for (const id of ids) expect(id).toMatch(/^lib-group-[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect(libraryGroupId('Pads & Strings')).toBe('lib-group-pads-strings');
    expect(libraryGroupId('Brass & Winds')).toBe('lib-group-brass-winds');
    expect(libraryGroupId('Keys')).toBe('lib-group-keys');
    expect(categories).toEqual(expect.arrayContaining(['Keys', 'Guitars', 'Drums', 'Synth', 'Bass', 'Pads & Strings', 'Brass & Winds']));
  });
});
