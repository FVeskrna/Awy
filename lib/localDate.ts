import { format, parseISO, subDays } from 'date-fns';

/** Today's date as "YYYY-MM-DD" in the device's own timezone (not UTC, which flips at 1–2 a.m. in Prague). */
export const todayKey = (now: Date = new Date()) => format(now, 'yyyy-MM-dd');

/** The day before a "YYYY-MM-DD" date. */
export const dayBefore = (key: string) => format(subDays(parseISO(key), 1), 'yyyy-MM-dd');

/** A "YYYY-MM-DD" due date is overdue once that whole day has passed (due today is not overdue). */
export const isOverdueKey = (key: string, now: Date = new Date()) => key.slice(0, 10) < todayKey(now);
