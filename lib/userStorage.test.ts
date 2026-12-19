import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
  clear: () => store.clear(),
});
const realKeys = Object.keys;
vi.spyOn(Object, 'keys').mockImplementation((o: object) => (o === (globalThis as any).localStorage ? [...store.keys()] : realKeys(o)));

const { readUserData, writeUserData, clearAppLocalData, isOwnLocalKey, userKey } = await import('./userStorage');

beforeEach(() => store.clear());

describe('per-account local data', () => {
  it('keeps accounts apart', () => {
    writeUserData('awy_gift_ideas', 'alice', [{ name: 'Mom' }]);
    expect(readUserData('awy_gift_ideas', 'alice')).toEqual([{ name: 'Mom' }]);
    expect(readUserData('awy_gift_ideas', 'bob')).toBeNull();
  });

  it('moves a pre-scoping copy to the first account that loads it, once', () => {
    store.set('awy_whiteboards', JSON.stringify([{ id: 'b1' }]));
    expect(readUserData('awy_whiteboards', 'alice')).toEqual([{ id: 'b1' }]);
    expect(store.has('awy_whiteboards')).toBe(false);
    expect(readUserData('awy_whiteboards', 'bob')).toBeNull();
  });

  it('does nothing without an account', () => {
    writeUserData('awy_gift_ideas', null, [1]);
    expect(store.size).toBe(0);
    expect(readUserData('awy_gift_ideas', undefined)).toBeNull();
  });

  it('clears all AWY data on sign-out but nothing else', () => {
    store.set(userKey('awy_gift_ideas', 'alice'), '[]');
    store.set('awy_cache:alice:tasks', '[]');
    store.set('tool_jwt_input', '"x"');
    store.set('toolbox_pinned_tools', '[]');
    store.set('sb-auth', 'session');
    store.set('auth_session_expired', 'true');
    clearAppLocalData();
    expect([...store.keys()].sort()).toEqual(['auth_session_expired', 'sb-auth']);
  });

  it('recognises own and unscoped keys for export', () => {
    expect(isOwnLocalKey('awy_gift_currency', 'alice')).toBe(true);
    expect(isOwnLocalKey('awy_gift_ideas:alice', 'alice')).toBe(true);
    expect(isOwnLocalKey('awy_gift_ideas:bob', 'alice')).toBe(false);
  });
});
