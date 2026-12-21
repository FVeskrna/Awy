import { dayBefore } from './localDate';

export interface HabitDay {
  streak: number;
  completedToday: boolean;
  lastCompletedDate: string | null;
}

/** Ticks or unticks a habit for `today` ("YYYY-MM-DD"), keeping the streak in step. */
export function toggleHabit<T extends HabitDay>(habit: T, today: string): T {
  if (!habit.completedToday) {
    return { ...habit, completedToday: true, lastCompletedDate: today, streak: habit.streak + 1 };
  }
  const streak = Math.max(0, habit.streak - 1);
  // Unticking today: the streak (if any is left) last continued yesterday.
  return { ...habit, completedToday: false, streak, lastCompletedDate: streak > 0 ? dayBefore(today) : null };
}

/** Start of a new day: clears the tick, and ends the streak if a whole day was missed. */
export function startNewDay<T extends HabitDay>(habit: T, today: string): T {
  const continues = habit.lastCompletedDate === today || habit.lastCompletedDate === dayBefore(today);
  return { ...habit, completedToday: habit.lastCompletedDate === today, streak: continues ? habit.streak : 0 };
}
