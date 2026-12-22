import { addDays, format, parseISO } from 'date-fns';
import { dayBefore } from './localDate';

/** `completedDates` is the record; the other fields are worked out from it. Days are "YYYY-MM-DD". */
export interface HabitDays {
  completedDates: string[];
  streak: number;
  completedToday: boolean;
  lastCompletedDate: string | null;
}

/** Days ticked in a row up to now. Today still being open doesn't end the streak; a missed yesterday does. */
export function currentStreak(completedDates: string[], today: string): number {
  const done = new Set(completedDates);
  let day = done.has(today) ? today : dayBefore(today);
  let streak = 0;
  while (done.has(day)) {
    streak++;
    day = dayBefore(day);
  }
  return streak;
}

/** The habit with these ticked days, and its streak and today's tick worked out from them. */
export function withCompletedDates<T extends object>(habit: T, dates: string[], today: string): T & HabitDays {
  const completedDates = [...new Set(dates)].sort();
  return {
    ...habit,
    completedDates,
    streak: currentStreak(completedDates, today),
    completedToday: completedDates.includes(today),
    lastCompletedDate: completedDates[completedDates.length - 1] ?? null,
  };
}

/** Ticks or unticks a habit on any day up to today. */
export function toggleHabitDay<T extends HabitDays>(habit: T, day: string, today: string): T {
  if (day > today) return habit;
  const dates = habit.completedDates.includes(day)
    ? habit.completedDates.filter(d => d !== day)
    : [...habit.completedDates, day];
  return withCompletedDates(habit, dates, today);
}

/** The ticked days behind an old streak counter, from before single days were recorded. */
export function datesFromStreak(streak: number, lastCompletedDate: string | null): string[] {
  if (!lastCompletedDate) return [];
  // The last ticked day is certain even if the counter has since been reset to 0.
  return daysEndingOn(lastCompletedDate, Math.max(1, streak));
}

/** `count` days in order, the last one being `end`. */
export function daysEndingOn(end: string, count: number): string[] {
  const last = parseISO(end);
  return Array.from({ length: count }, (_, i) => format(addDays(last, i - count + 1), 'yyyy-MM-dd'));
}
