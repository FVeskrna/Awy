import { supabase } from './supabase';

/**
 * Two small guards that make "load a list, edit it, save the list" safe.
 *
 * 1. Known ids. Several services save a whole collection and delete rows that are no longer in
 *    it. They used to compute "rows to delete" as everything in Supabase that isn't in the list,
 *    so a list that failed to load (and came back empty) deleted everything on the next save.
 *    Now a service may only delete ids it has actually seen come back from Supabase (or saved
 *    itself) and that the user has since removed.
 *
 * 2. Offline cache. The last successful load of each collection is kept in localStorage, per
 *    signed-in user, and returned when Supabase can't be reached, so modules show your data
 *    instead of looking empty. Cached data never counts as "known" for deletes.
 */

// ---------- known ids ----------

const known = new Map<string, Set<string>>();

/** Record ids confirmed to exist in Supabase for a collection (after a successful load or save). */
export function rememberIds(collection: string, ids: Iterable<string>) {
  let set = known.get(collection);
  if (!set) {
    set = new Set();
    known.set(collection, set);
  }
  for (const id of ids) set.add(id);
}

/** Ids that were known to exist and are missing from `currentIds`: the only ones safe to delete. */
export function removedIds(collection: string, currentIds: Iterable<string>): string[] {
  const set = known.get(collection);
  if (!set || set.size === 0) return [];
  const current = new Set(currentIds);
  return [...set].filter(id => !current.has(id));
}

export function forgetIds(collection: string, ids: Iterable<string>) {
  const set = known.get(collection);
  if (!set) return;
  for (const id of ids) set.delete(id);
}

/**
 * Delete the rows the user removed since they were loaded, then upsert the current rows.
 * Returns false if any step failed (the caller's in-memory state is still the source of truth).
 */
export async function syncCollection<Row extends { id: string }>(
  table: string,
  rows: Row[],
): Promise<boolean> {
  let ok = true;
  const toDelete = removedIds(table, rows.map(r => r.id));
  if (toDelete.length > 0) {
    const { error } = await supabase.from(table).delete().in('id', toDelete);
    if (error) {
      console.error(`dataSafety: error deleting from ${table}:`, error);
      ok = false;
    } else {
      forgetIds(table, toDelete);
    }
  }
  if (rows.length > 0) {
    const { error } = await supabase.from(table).upsert(rows);
    if (error) {
      console.error(`dataSafety: error saving ${table}:`, error);
      ok = false;
    } else {
      rememberIds(table, rows.map(r => r.id));
    }
  }
  return ok;
}

// ---------- offline cache ----------

const CACHE_PREFIX = 'awy_cache:';

async function cacheKey(name: string): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id;
  return uid ? `${CACHE_PREFIX}${uid}:${name}` : null;
}

export async function writeCache<T>(name: string, value: T) {
  const key = await cacheKey(name);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable: the cache is best-effort */
  }
}

async function readCache<T>(name: string): Promise<T | null> {
  const key = await cacheKey(name);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Run `load` (which should throw on failure). On success, cache and return the result with
 * `fresh: true`. On failure, return the cached copy with `fresh: false`, or null if there is none.
 */
export async function loadWithCache<T>(name: string, load: () => Promise<T>): Promise<{ data: T; fresh: boolean } | null> {
  try {
    const data = await load();
    await writeCache(name, data);
    return { data, fresh: true };
  } catch (err) {
    console.warn(`dataSafety: couldn't load ${name}, using offline copy if there is one.`, err);
    const cached = await readCache<T>(name);
    return cached === null ? null : { data: cached, fresh: false };
  }
}

/** Remove every cached collection (all users) from this device, e.g. on sign-out. */
export function clearAllCaches() {
  Object.keys(localStorage)
    .filter(k => k.startsWith(CACHE_PREFIX))
    .forEach(k => localStorage.removeItem(k));
  known.clear();
}
