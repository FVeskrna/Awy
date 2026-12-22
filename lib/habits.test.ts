import { describe, it, expect } from 'vitest';
import { currentStreak, datesFromStreak, daysEndingOn, toggleHabitDay, withCompletedDates } from './habits';
import { isOverdueKey, todayKey, dayBefore } from './localDate';

const today = '2026-12-22';
const h = (...dates: string[]) => withCompletedDates({ id: 'h', name: 'Read' }, dates, today);

describe('habits', () => {
  it('counts the days in a row up to today', () => {
    expect(currentStreak(['2026-12-20', '2026-12-21', '2026-12-22'], today)).toBe(3);
  });
  it('keeps the streak while today is still open, and ends it after a missed day', () => {
    expect(currentStreak(['2026-12-20', '2026-12-21'], today)).toBe(2);
    expect(currentStreak(['2026-12-19', '2026-12-20'], today)).toBe(0);
  });
  it('ticking a forgotten day joins the days on both sides', () => {
    const before = h('2026-12-18', '2026-12-19', '2026-12-21', '2026-12-22');
    expect(before.streak).toBe(2);
    expect(toggleHabitDay(before, '2026-12-20', today)).toMatchObject({ streak: 5, completedToday: true });
  });
  it('unticking a past day cuts the streak there', () => {
    expect(toggleHabitDay(h('2026-12-20', '2026-12-21', '2026-12-22'), '2026-12-21', today).streak).toBe(1);
  });
  it('ticking and unticking today', () => {
    const ticked = toggleHabitDay(h('2026-12-21'), today, today);
    expect(ticked).toMatchObject({ streak: 2, completedToday: true, lastCompletedDate: today });
    expect(toggleHabitDay(ticked, today, today)).toMatchObject({ streak: 1, completedToday: false, lastCompletedDate: '2026-12-21' });
  });
  it('ignores days in the future', () => {
    expect(toggleHabitDay(h(), '2026-12-23', today).completedDates).toEqual([]);
  });
  it('works across month and year ends', () => {
    expect(currentStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01')).toBe(3);
    expect(daysEndingOn('2027-01-01', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(dayBefore('2027-03-01')).toBe('2027-02-28');
  });
  it('turns an old streak counter into days, so existing streaks carry over', () => {
    expect(datesFromStreak(3, '2026-12-21')).toEqual(['2026-12-19', '2026-12-20', '2026-12-21']);
    expect(currentStreak(datesFromStreak(3, '2026-12-21'), today)).toBe(3);
    expect(datesFromStreak(0, '2026-12-10')).toEqual(['2026-12-10']);
    expect(datesFromStreak(0, null)).toEqual([]);
  });
});

describe('local dates', () => {
  it('uses the local day, not UTC, just after midnight', () => {
    const justAfterMidnight = new Date(2026, 11, 22, 0, 30); // 00:30 local time
    expect(todayKey(justAfterMidnight)).toBe('2026-12-22');
  });
  it('a task due today is not overdue, even late in the day', () => {
    const lateEvening = new Date(2026, 11, 21, 23, 0);
    expect(isOverdueKey('2026-12-21', lateEvening)).toBe(false);
    expect(isOverdueKey('2026-12-20', lateEvening)).toBe(true);
    expect(isOverdueKey('2026-12-22', lateEvening)).toBe(false);
  });
});
