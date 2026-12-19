import { supabase } from '../lib/supabase';
import { loadWithCache } from '../lib/dataSafety';

/**
 * Deep Work session history, stored in Supabase (focus_sessions). It used to live only in this
 * browser's localStorage ("awy_focus_stats"); that legacy history is uploaded once, and sessions
 * that can't be saved (offline, table missing) wait there until the next successful load.
 */

export interface FocusSession {
  id?: string;
  taskId: string;
  taskTitle: string;
  /** Seconds focused. */
  duration: number;
  distractions: number;
  /** When the session ended, epoch ms. */
  timestamp: number;
}

const PENDING_KEY = 'awy_focus_stats';

const readPending = (): FocusSession[] => {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]');
  } catch {
    return [];
  }
};

const getUserId = async () => (await supabase.auth.getSession()).data.session?.user?.id;

const toRow = (s: FocusSession, userId: string) => ({
  // Stable ids for legacy sessions, so uploading twice can't duplicate them.
  id: s.id ?? `focus-${s.timestamp}-${(s.taskId || 'none').slice(0, 24)}`,
  user_id: userId,
  task_id: s.taskId || null,
  task_title: s.taskTitle || null,
  duration_seconds: Math.max(0, Math.round(s.duration)),
  distractions: s.distractions || 0,
  ended_at: new Date(s.timestamp).toISOString(),
});

/** Uploads sessions that only exist on this device; clears them once Supabase has them. */
async function uploadPending(userId: string): Promise<boolean> {
  const pending = readPending();
  if (pending.length === 0) return true;
  const { error } = await supabase.from('focus_sessions').upsert(pending.map(s => toRow(s, userId)));
  if (error) return false;
  localStorage.removeItem(PENDING_KEY);
  return true;
}

export const focusService = {
  async getSessions(): Promise<FocusSession[]> {
    const userId = await getUserId();
    if (userId) await uploadPending(userId);
    const res = await loadWithCache<FocusSession[]>('focus_sessions', async () => {
      const { data, error } = await supabase
        .from('focus_sessions')
        .select('*')
        .order('ended_at', { ascending: true })
        .limit(2000);
      if (error) throw error;
      return (data || []).map((r: any) => ({
        id: r.id,
        taskId: r.task_id ?? '',
        taskTitle: r.task_title ?? '',
        duration: r.duration_seconds ?? 0,
        distractions: r.distractions ?? 0,
        timestamp: Date.parse(r.ended_at) || 0,
      }));
    });
    // Anything still waiting to upload is shown too, so the history never looks shorter.
    return [...(res?.data ?? []), ...readPending()].sort((a, b) => a.timestamp - b.timestamp);
  },

  async addSession(session: FocusSession): Promise<void> {
    const withId = { ...session, id: session.id ?? `focus-${session.timestamp}-${Math.random().toString(36).slice(2, 8)}` };
    const userId = await getUserId();
    if (userId) {
      const { error } = await supabase.from('focus_sessions').insert(toRow(withId, userId));
      if (!error) return;
      console.warn('focusService: session kept on this device until it can be saved.', error.message);
    }
    localStorage.setItem(PENDING_KEY, JSON.stringify([...readPending(), withId]));
  },
};
