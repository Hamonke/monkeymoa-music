// Persistent collapse state for the sound library's instrument categories (kept per browser in
// localStorage). Pure helpers, so they are easy to unit test without a DOM.
export type CollapsedGroups = Record<string, true>;

export const LIBRARY_GROUPS_KEY = 'openband.library.collapsed';

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Parse the saved state; malformed JSON or odd values simply mean "everything expanded". */
export function parseCollapsedGroups(raw: string | null): CollapsedGroups {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: CollapsedGroups = {};
    for (const [category, value] of Object.entries(parsed as Record<string, unknown>)) if (value === true) out[category] = true;
    return out;
  } catch {
    return {};
  }
}

export function readCollapsedGroups(storage: ReadableStorage | null = browserStorage()): CollapsedGroups {
  if (!storage) return {};
  try {
    return parseCollapsedGroups(storage.getItem(LIBRARY_GROUPS_KEY));
  } catch {
    return {};
  }
}

export function writeCollapsedGroups(groups: CollapsedGroups, storage: WritableStorage | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(LIBRARY_GROUPS_KEY, JSON.stringify(groups));
  } catch {
    // Storage blocked or full: the in-memory state still works for this session.
  }
}

export function toggleCollapsedGroup(groups: CollapsedGroups, category: string): CollapsedGroups {
  const next: CollapsedGroups = { ...groups };
  if (next[category]) delete next[category];
  else next[category] = true;
  return next;
}

/** A DOM-id-safe id for a category's preset list (used by aria-controls). */
export function libraryGroupId(category: string): string {
  return `lib-group-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
}
