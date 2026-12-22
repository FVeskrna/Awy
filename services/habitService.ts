import { todayKey } from '../lib/localDate';
import { datesFromStreak, withCompletedDates } from '../lib/habits';
import { Habit, ChecklistData } from '../types';
import { supabase } from '../lib/supabase';
import { loadWithCache, rememberIds, syncCollection, writeCache } from '../lib/dataSafety';

// Helper to get current user ID
const getUserId = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id;
};

/** Before single days were recorded, a habit only had its streak counter. */
type StoredHabit = Omit<Habit, 'completedDates'> & { completedDates?: string[] | null };

const mapHabit = (h: any): StoredHabit => ({
  id: h.id,
  name: h.name,
  completedDates: h.completed_dates,
  streak: h.streak,
  completedToday: h.completed_today,
  lastCompletedDate: h.last_completed_date,
});

export const habitService = {
  async getData(): Promise<ChecklistData> {
    const userId = await getUserId();
    if (!userId) return { items: [] };

    const res = await loadWithCache<StoredHabit[]>('habits', async () => {
      const { data, error } = await supabase.from('habits').select('*');
      if (error) throw error;
      return (data || []).map(mapHabit);
    });
    if (!res) return { items: [] };
    if (res.fresh) rememberIds('habits', res.data.map(h => h.id));

    // Streak and today's tick are worked out from the ticked days on every load, so a new day
    // needs no reset.
    const today = todayKey();
    return {
      items: res.data.map(h =>
        withCompletedDates(h, h.completedDates ?? datesFromStreak(h.streak, h.lastCompletedDate), today)),
    };
  },

  async saveData(data: ChecklistData): Promise<void> {
    const userId = await getUserId();
    if (!userId) {
      console.warn('habitService.saveData: No user ID');
      return;
    }

    // Only deletes habits that were loaded and have since been removed (see lib/dataSafety).
    await syncCollection('habits', data.items.map(h => ({
      id: h.id,
      user_id: userId,
      name: h.name,
      completed_dates: h.completedDates,
      streak: h.streak,
      completed_today: h.completedToday,
      last_completed_date: h.lastCompletedDate
    })));
    await writeCache('habits', data.items);
  }
};
