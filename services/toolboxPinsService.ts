import { supabase } from '../lib/supabase';
import { mergeCategories } from '../lib/taskCategories';

/**
 * Toolbox tools pinned to the dashboard widget. Synced per user (user_settings.toolbox_pinned_tools)
 * with a local copy for instant reads; used to be local-only, so pins differed per device.
 */

const KEY = 'toolbox_pinned_tools';
export const PINS_CHANGED_EVENT = 'awy-toolbox-pins-changed';

const getUserId = async () => (await supabase.auth.getSession()).data.session?.user?.id;

export function getLocalPins(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}

function setLocalPins(ids: string[]) {
  localStorage.setItem(KEY, JSON.stringify(ids));
  window.dispatchEvent(new Event(PINS_CHANGED_EVENT)); // same-tab listeners (the widget)
}

async function saveRemote(ids: string[]) {
  const userId = await getUserId();
  if (!userId) return;
  const { error } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, toolbox_pinned_tools: ids, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) console.warn('toolbox pins not synced (is the migration applied?)', error.message);
}

/** Synced pins merged with this device's; uploads pins only known here. */
export async function loadPins(): Promise<string[]> {
  const local = getLocalPins();
  const userId = await getUserId();
  if (!userId) return local;
  const { data, error } = await supabase.from('user_settings').select('toolbox_pinned_tools').eq('user_id', userId).maybeSingle();
  if (error) return local;
  const remote: string[] = data?.toolbox_pinned_tools ?? [];
  const merged = mergeCategories(remote, local); // same "ordered, unique" merge
  setLocalPins(merged);
  if (merged.length !== remote.length) await saveRemote(merged);
  return merged;
}

export function savePins(ids: string[]) {
  setLocalPins(ids);
  saveRemote(ids);
}
