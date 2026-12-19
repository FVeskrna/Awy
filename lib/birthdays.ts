import { differenceInCalendarDays, isLeapYear, parseISO } from 'date-fns';
import { toDay, todayStr } from './recurrence';

export interface UpcomingBirthday {
  /** The next birthday date, yyyy-MM-dd (today counts). */
  date: string;
  daysUntil: number;
  /** Age they turn, if the birth year looks real (not a placeholder year). */
  turning: number | null;
}

/** Next occurrence of a birthday (yyyy-MM-dd) on or after `today`. 29 Feb falls on 28 Feb in other years. */
export function nextBirthday(birthday: string, today = todayStr()): UpcomingBirthday | null {
  const birth = parseISO(birthday);
  if (Number.isNaN(birth.getTime())) return null;
  const now = parseISO(today);
  const month = birth.getMonth();
  const day = birth.getDate();

  const onYear = (year: number) => {
    const d = month === 1 && day === 29 && !isLeapYear(new Date(year, 0, 1)) ? 28 : day;
    return new Date(year, month, d);
  };

  let next = onYear(now.getFullYear());
  if (differenceInCalendarDays(next, now) < 0) next = onYear(now.getFullYear() + 1);

  const birthYear = birth.getFullYear();
  const turning = birthYear > 1900 && birthYear <= now.getFullYear() ? next.getFullYear() - birthYear : null;
  return { date: toDay(next), daysUntil: differenceInCalendarDays(next, now), turning };
}

/** "today", "tomorrow", "in 12 days". */
export function whenLabel(daysUntil: number): string {
  if (daysUntil === 0) return 'today';
  if (daysUntil === 1) return 'tomorrow';
  return `in ${daysUntil} days`;
}

export function upcomingBirthdays<T extends { birthday?: string | null }>(people: T[], withinDays: number, today = todayStr()) {
  return people
    .map(p => ({ person: p, next: p.birthday ? nextBirthday(p.birthday, today) : null }))
    .filter((x): x is { person: T; next: UpcomingBirthday } => !!x.next && x.next.daysUntil <= withinDays)
    .sort((a, b) => a.next.daysUntil - b.next.daysUntil);
}
