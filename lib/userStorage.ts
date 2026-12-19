/**
 * localStorage scoped to the signed-in account ("awy_gift_ideas:<userId>"), so one account can never
 * see or upload another account's local copy on a shared device.
 *
 * Copies saved before scoping (plain "awy_gift_ideas") are moved to the first account that loads them.
 */

export const userKey = (base: string, userId: string | null | undefined) => (userId ? `${base}:${userId}` : base);

export function readUserData<T>(base: string, userId: string | null | undefined): T | null {
  if (!userId) return null;
  try {
    const scoped = localStorage.getItem(userKey(base, userId));
    if (scoped !== null) return JSON.parse(scoped) as T;
    const legacy = localStorage.getItem(base);
    if (legacy !== null) {
      localStorage.setItem(userKey(base, userId), legacy);
      localStorage.removeItem(base);
      return JSON.parse(legacy) as T;
    }
  } catch {
    /* unreadable copy: treat as empty */
  }
  return null;
}

export function writeUserData(base: string, userId: string | null | undefined, value: unknown) {
  if (!userId) return;
  try {
    localStorage.setItem(userKey(base, userId), JSON.stringify(value));
  } catch {
    /* storage full or unavailable */
  }
}

/** Prefixes of everything AWY keeps in this browser (data copies, preferences, tool inputs). */
const APP_PREFIXES = ['awy_', 'tool_', 'toolbox_'];

/** Removes all of AWY's local data from this device (on sign-out). Everything that matters is in Supabase. */
export function clearAppLocalData() {
  for (const key of Object.keys(localStorage)) {
    if (APP_PREFIXES.some(p => key.startsWith(p))) localStorage.removeItem(key);
  }
}

/** Local keys that belong to `userId` or to no account (for the data export). */
export function isOwnLocalKey(key: string, userId: string): boolean {
  const scoped = key.indexOf(':');
  return scoped === -1 || key.slice(scoped + 1) === userId;
}
