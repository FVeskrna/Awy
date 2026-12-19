import { beforeEach, describe, expect, it, vi } from 'vitest';

// --- Supabase stub: records deletes/upserts so we can assert exactly what would be sent. ---
const calls: { op: 'delete' | 'upsert'; table: string; ids: string[] }[] = [];
let failNext: 'delete' | 'upsert' | null = null;
let sessionUserId: string | null = 'user-1';

vi.mock('./supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: sessionUserId ? { user: { id: sessionUserId } } : null } }),
    },
    from: (table: string) => ({
      delete: () => ({
        in: async (_col: string, ids: string[]) => {
          calls.push({ op: 'delete', table, ids });
          if (failNext === 'delete') { failNext = null; return { error: { message: 'boom' } }; }
          return { error: null };
        },
      }),
      upsert: async (rows: { id: string }[]) => {
        calls.push({ op: 'upsert', table, ids: rows.map(r => r.id) });
        if (failNext === 'upsert') { failNext = null; return { error: { message: 'boom' } }; }
        return { error: null };
      },
    }),
  },
}));

// Minimal localStorage for the cache (tests run in Node).
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
  clear: () => store.clear(),
});
// Object.keys(localStorage) is used by clearAllCaches; expose stored keys as own properties.
const realKeys = Object.keys;
vi.spyOn(Object, 'keys').mockImplementation((o: object) => (o === (globalThis as any).localStorage ? [...store.keys()] : realKeys(o)));

const { rememberIds, removedIds, forgetIds, syncCollection, loadWithCache, clearAllCaches } = await import('./dataSafety');

beforeEach(() => {
  calls.length = 0;
  failNext = null;
  sessionUserId = 'user-1';
  store.clear();
  clearAllCaches();
});

describe('removedIds', () => {
  it('returns nothing when no ids were ever loaded (e.g. the load failed)', () => {
    expect(removedIds('notes', [])).toEqual([]);
    expect(removedIds('notes', ['a'])).toEqual([]);
  });

  it('returns only ids that were loaded and are now missing', () => {
    rememberIds('notes', ['a', 'b', 'c']);
    expect(removedIds('notes', ['a', 'c', 'new'])).toEqual(['b']);
  });

  it('keeps collections separate', () => {
    rememberIds('notes', ['a']);
    expect(removedIds('snippets', [])).toEqual([]);
  });

  it('forgets ids once they are gone', () => {
    rememberIds('notes', ['a', 'b']);
    forgetIds('notes', ['b']);
    expect(removedIds('notes', ['a'])).toEqual([]);
  });
});

describe('syncCollection', () => {
  it('never deletes when nothing was loaded: an empty list after a failed load is harmless', async () => {
    const ok = await syncCollection('habits', [{ id: 'x' }]);
    expect(ok).toBe(true);
    expect(calls).toEqual([{ op: 'upsert', table: 'habits', ids: ['x'] }]);
  });

  it('deletes only the rows the user removed, then upserts the rest', async () => {
    rememberIds('habits', ['a', 'b', 'c']);
    await syncCollection('habits', [{ id: 'a' }, { id: 'c' }]);
    expect(calls).toEqual([
      { op: 'delete', table: 'habits', ids: ['b'] },
      { op: 'upsert', table: 'habits', ids: ['a', 'c'] },
    ]);
  });

  it('does not upsert an empty list', async () => {
    rememberIds('habits', ['a']);
    await syncCollection('habits', []);
    expect(calls).toEqual([{ op: 'delete', table: 'habits', ids: ['a'] }]);
  });

  it('remembers newly saved rows so a later removal is deleted', async () => {
    await syncCollection('notes', [{ id: 'n1' }]);
    calls.length = 0;
    await syncCollection('notes', []);
    expect(calls).toEqual([{ op: 'delete', table: 'notes', ids: ['n1'] }]);
  });

  it('keeps a row known if its delete failed, and reports failure', async () => {
    rememberIds('notes', ['a']);
    failNext = 'delete';
    expect(await syncCollection('notes', [])).toBe(false);
    expect(removedIds('notes', [])).toEqual(['a']);
  });
});

describe('loadWithCache', () => {
  it('returns fresh data and caches it per user', async () => {
    const res = await loadWithCache('tasks', async () => [{ id: 1 }]);
    expect(res).toEqual({ data: [{ id: 1 }], fresh: true });
    expect(store.get('awy_cache:user-1:tasks')).toBe(JSON.stringify([{ id: 1 }]));
  });

  it('falls back to the cached copy when loading fails', async () => {
    await loadWithCache('tasks', async () => [{ id: 1 }]);
    const res = await loadWithCache('tasks', async () => { throw new Error('offline'); });
    expect(res).toEqual({ data: [{ id: 1 }], fresh: false });
  });

  it('returns null when loading fails and nothing is cached', async () => {
    expect(await loadWithCache('tasks', async () => { throw new Error('offline'); })).toBeNull();
  });

  it("never serves one user's cache to another", async () => {
    await loadWithCache('tasks', async () => [{ id: 1 }]);
    sessionUserId = 'user-2';
    expect(await loadWithCache('tasks', async () => { throw new Error('offline'); })).toBeNull();
  });

  it('clearAllCaches removes every cached collection', async () => {
    await loadWithCache('tasks', async () => [{ id: 1 }]);
    store.set('awy_gift_ideas', '[]'); // non-cache AWY data stays
    clearAllCaches();
    expect([...store.keys()]).toEqual(['awy_gift_ideas']);
  });
});
