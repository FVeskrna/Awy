import { describe, expect, it } from 'vitest';
import {
  describeRule, nextDueAfterCompletion, nextDueDate, occurrencesInRange, presetOf, ruleForPreset, withNextOccurrences, Recurrence,
} from './recurrence';

// 2026-12-18 is a Friday.
describe('nextDueDate', () => {
  it('daily', () => {
    expect(nextDueDate({ freq: 'daily', interval: 1 }, '2026-12-31')).toBe('2027-01-01');
    expect(nextDueDate({ freq: 'daily', interval: 3 }, '2026-12-18')).toBe('2026-12-21');
  });

  it('weekdays skip the weekend', () => {
    const rule = ruleForPreset('weekdays', '2026-12-18')!;
    expect(nextDueDate(rule, '2026-12-18')).toBe('2026-12-21'); // Fri -> Mon
    expect(nextDueDate(rule, '2026-12-21')).toBe('2026-12-22');
  });

  it('weekly on the anchor weekday', () => {
    const rule = ruleForPreset('weekly', '2026-12-18')!;
    expect(nextDueDate(rule, '2026-12-18')).toBe('2026-12-25');
  });

  it('weekly on several days', () => {
    const rule: Recurrence = { freq: 'weekly', interval: 1, weekdays: [1, 4] }; // Mon, Thu
    expect(nextDueDate(rule, '2026-12-14')).toBe('2026-12-17');
    expect(nextDueDate(rule, '2026-12-17')).toBe('2026-12-21');
  });

  it('every 2 weeks', () => {
    const rule = ruleForPreset('biweekly', '2026-12-18')!;
    expect(nextDueDate(rule, '2026-12-18')).toBe('2027-01-01');
  });

  it('monthly keeps the intended day after short months', () => {
    const rule = ruleForPreset('monthly', '2027-01-31')!;
    const feb = nextDueDate(rule, '2027-01-31');
    expect(feb).toBe('2027-02-28');
    expect(nextDueDate(rule, feb)).toBe('2027-03-31');
  });

  it('yearly, including 29 February', () => {
    expect(nextDueDate({ freq: 'yearly', interval: 1 }, '2026-12-18')).toBe('2027-12-18');
    expect(nextDueDate({ freq: 'yearly', interval: 1 }, '2028-02-29')).toBe('2029-02-28');
  });
});

describe('nextDueAfterCompletion', () => {
  it('moves on from the due date when on time', () => {
    expect(nextDueAfterCompletion({ freq: 'daily', interval: 1 }, '2026-12-18', '2026-12-18')).toBe('2026-12-19');
  });
  it('skips missed dates so the next one is not overdue', () => {
    expect(nextDueAfterCompletion({ freq: 'daily', interval: 1 }, '2026-12-01', '2026-12-18')).toBe('2026-12-19');
  });
  it('uses today when there was no due date', () => {
    expect(nextDueAfterCompletion({ freq: 'weekly', interval: 1, weekdays: [5] }, '', '2026-12-18')).toBe('2026-12-25');
  });
  it('completing early still moves to the next occurrence after the due date', () => {
    expect(nextDueAfterCompletion({ freq: 'monthly', interval: 1, monthDay: 20 }, '2026-12-20', '2026-12-18')).toBe('2027-01-20');
  });
});

describe('occurrencesInRange', () => {
  it('lists future occurrences inside the range only', () => {
    expect(occurrencesInRange({ freq: 'weekly', interval: 1, weekdays: [1] }, '2026-12-07', '2026-12-10', '2026-12-31'))
      .toEqual(['2026-12-14', '2026-12-21', '2026-12-28']);
  });
});

describe('presets and descriptions', () => {
  it('round-trips presets', () => {
    for (const p of ['daily', 'weekdays', 'weekly', 'biweekly', 'monthly', 'yearly'] as const) {
      expect(presetOf(ruleForPreset(p, '2026-12-18'))).toBe(p);
    }
    expect(presetOf(null)).toBe('never');
    expect(presetOf({ freq: 'daily', interval: 3 })).toBeNull();
  });
  it('describes rules', () => {
    expect(describeRule(ruleForPreset('weekdays', '2026-12-18')!)).toBe('Weekdays');
    expect(describeRule({ freq: 'weekly', interval: 1, weekdays: [4, 1] })).toBe('Weekly on Mon, Thu');
    expect(describeRule({ freq: 'monthly', interval: 1, monthDay: 22 })).toBe('Monthly on the 22nd');
    expect(describeRule({ freq: 'daily', interval: 3 })).toBe('Every 3 days');
  });
});

describe('withNextOccurrences', () => {
  const rule: Recurrence = { freq: 'daily', interval: 1 };
  const base = { id: 'a', status: 'todo', completed: false, dueDate: '2026-12-18', recurrence: rule, createdAt: 1 };
  let n = 0;
  const makeId = () => `new-${++n}`;

  it('spawns the next occurrence when a recurring task is completed', () => {
    const out = withNextOccurrences([base], [{ ...base, status: 'done', completed: true }], makeId, '2026-12-18');
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: 'a', status: 'done', recurrence: null });
    expect(out[1]).toMatchObject({ status: 'todo', completed: false, dueDate: '2026-12-19', recurrence: rule });
  });

  it("also moves on when marked won't do", () => {
    expect(withNextOccurrences([base], [{ ...base, status: 'wont_do' }], makeId, '2026-12-18')).toHaveLength(2);
  });

  it('does nothing for edits that are not a completion', () => {
    expect(withNextOccurrences([base], [{ ...base, dueDate: '2026-12-20' }], makeId)).toHaveLength(1);
  });

  it('does not spawn again when an already-closed task is edited', () => {
    const closed = { ...base, status: 'done', recurrence: rule };
    expect(withNextOccurrences([closed], [{ ...closed }], makeId)).toHaveLength(1);
  });

  it('ignores non-recurring tasks', () => {
    const plain = { ...base, recurrence: null };
    expect(withNextOccurrences([plain], [{ ...plain, status: 'done' }], makeId)).toHaveLength(1);
  });
});
