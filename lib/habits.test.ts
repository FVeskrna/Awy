import { describe, it, expect } from 'vitest';
import { toggleHabit, startNewDay } from './habits';
import { isOverdueKey, todayKey, dayBefore } from './localDate';

const h = (streak: number, completedToday: boolean, lastCompletedDate: string | null) => ({ id: 'h', name: 'Read', streak, completedToday, lastCompletedDate });

describe('habits', () => {
  it('ticking adds to the streak and records today', () => {
    expect(toggleHabit(h(3, false, '2026-12-20'), '2026-12-21')).toMatchObject({ streak: 4, completedToday: true, lastCompletedDate: '2026-12-21' });
  });
  it('unticking undoes it, so a missed day still ends the streak', () => {
    const undone = toggleHabit(toggleHabit(h(3, false, '2026-12-20'), '2026-12-21'), '2026-12-21');
    expect(undone).toMatchObject({ streak: 3, completedToday: false, lastCompletedDate: '2026-12-20' });
    expect(startNewDay(undone, '2026-12-22').streak).toBe(0);
  });
  it('a new day keeps the streak if yesterday was ticked', () => {
    expect(startNewDay(h(5, true, '2026-12-21'), '2026-12-22')).toMatchObject({ streak: 5, completedToday: false });
  });
  it('a new day ends the streak after a missed day', () => {
    expect(startNewDay(h(12, false, '2026-12-19'), '2026-12-21')).toMatchObject({ streak: 0, completedToday: false });
  });
  it('works across month and year ends', () => {
    expect(startNewDay(h(2, true, '2026-12-31'), '2027-01-01').streak).toBe(2);
    expect(dayBefore('2027-03-01')).toBe('2027-02-28');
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
