import { todayKey } from '../lib/localDate';
import { startNewDay } from '../lib/habits';

import { Habit, ChecklistData } from '../components/modules/ChecklistModule';

import { supabase } from '../lib/supabase';
import { loadWithCache, rememberIds, syncCollection, writeCache } from '../lib/dataSafety';

// Helper to get current user ID
const getUserId = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id;
};

const mapHabit = (h: any): Habit => ({
  id: h.id,
  name: h.name,
  streak: h.streak,
  completedToday: h.completed_today,
  lastCompletedDate: h.last_completed_date,
});

export const habitService = {
  async getData(): Promise<ChecklistData> {
    const today = todayKey();
    const userId = await getUserId();
    if (!userId) return { lastResetDate: today, items: [] };

    const [settingsRes, habitsRes] = await Promise.all([
      supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
      loadWithCache<Habit[]>('habits', async () => {
        const { data, error } = await supabase.from('habits').select('*');
        if (error) throw error;
        return (data || []).map(mapHabit);
      }),
    ]);

    if (!habitsRes) return { lastResetDate: today, items: [] };
    if (habitsRes.fresh) rememberIds('habits', habitsRes.data.map(h => h.id));

    let items = habitsRes.data;
    let lastResetDate = settingsRes.data?.checklist_last_reset_date || today;

    // New day: clear today's ticks. Only write that back when the habits actually loaded from
    // Supabase; saving an empty or stale list used to be able to delete every habit.
    if (lastResetDate !== today) {
      items = items.map(h => startNewDay(h, today));
      lastResetDate = today;
      if (habitsRes.fresh && !settingsRes.error) this.saveData({ lastResetDate, items });
    }

    return { lastResetDate, items };
  },

  async saveData(data: ChecklistData): Promise<void> {
    const userId = await getUserId();
    if (!userId) {
      console.warn('habitService.saveData: No user ID');
      return;
    }

    await supabase.from('user_settings').upsert({
      user_id: userId,
      checklist_last_reset_date: data.lastResetDate
    });

    // Only deletes habits that were loaded and have since been removed (see lib/dataSafety).
    await syncCollection('habits', data.items.map(h => ({
      id: h.id,
      user_id: userId,
      name: h.name,
      streak: h.streak,
      completed_today: h.completedToday,
      last_completed_date: h.lastCompletedDate
    })));
    await writeCache('habits', data.items);
  }
};
