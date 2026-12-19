/**
 * Work / Personal spaces.
 *
 * Items aren't tagged one by one. Instead the user assigns the things that already group them
 * (whole modules, Notes folders, Task categories, Snippet tags) to Work, Personal or Both, and the
 * active space hides whatever belongs to the other side. Anything unassigned counts as Both, so a
 * new folder or category never disappears unexpectedly.
 */

export type Space = 'work' | 'personal';
export type ActiveSpace = 'all' | Space;
export type Assignment = Space | 'both';
export type SpaceKind = 'modules' | 'noteFolders' | 'taskCategories' | 'snippetTags';

export type SpaceMap = Record<SpaceKind, Record<string, Assignment>>;

export const SPACE_KINDS: SpaceKind[] = ['modules', 'noteFolders', 'taskCategories', 'snippetTags'];

/** Sensible starting point; every entry can be changed in Settings › Spaces. */
export const DEFAULT_SPACE_MAP: SpaceMap = {
  modules: { worklog: 'work', meeting: 'work', gifts: 'personal' },
  noteFolders: { Work: 'work', Personal: 'personal', Journal: 'personal' },
  taskCategories: {},
  snippetTags: {},
};

const WORK_WORDS = ['work', 'job', 'office', 'client', 'clients', 'meeting', 'meetings', 'project', 'projects'];
const PERSONAL_WORDS = ['personal', 'home', 'family', 'journal', 'private', 'health', 'errands', 'household'];

/** Guess for names the user hasn't assigned yet: obvious names only, everything else is Both. */
export function guessAssignment(name: string): Assignment {
  const n = name.trim().toLowerCase();
  if (WORK_WORDS.includes(n)) return 'work';
  if (PERSONAL_WORDS.includes(n)) return 'personal';
  return 'both';
}

export function assignmentOf(map: SpaceMap, kind: SpaceKind, key: string | null | undefined): Assignment {
  if (!key) return 'both';
  const explicit = map[kind]?.[key];
  if (explicit) return explicit;
  // Modules default to Both; named groups get an obvious-name guess.
  return kind === 'modules' ? 'both' : guessAssignment(key);
}

export function isVisibleIn(active: ActiveSpace, assignment: Assignment): boolean {
  return active === 'all' || assignment === 'both' || assignment === active;
}

export function isKeyVisible(map: SpaceMap, active: ActiveSpace, kind: SpaceKind, key: string | null | undefined): boolean {
  return isVisibleIn(active, assignmentOf(map, kind, key));
}

/** Fill gaps from the defaults so older or partial stored maps keep working. */
export function normaliseSpaceMap(stored: unknown): SpaceMap {
  const src = (stored && typeof stored === 'object' ? stored : {}) as Partial<Record<SpaceKind, unknown>>;
  const out = {} as SpaceMap;
  for (const kind of SPACE_KINDS) {
    const entries = src[kind] && typeof src[kind] === 'object' ? (src[kind] as Record<string, unknown>) : {};
    const clean: Record<string, Assignment> = {};
    for (const [k, v] of Object.entries(entries)) {
      if (v === 'work' || v === 'personal' || v === 'both') clean[k] = v;
    }
    out[kind] = { ...DEFAULT_SPACE_MAP[kind], ...clean };
  }
  return out;
}

export const SPACE_LABEL: Record<ActiveSpace, string> = { all: 'All', work: 'Work', personal: 'Personal' };
