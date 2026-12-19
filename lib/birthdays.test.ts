import { describe, expect, it } from 'vitest';
import { nextBirthday, upcomingBirthdays, whenLabel } from './birthdays';

describe('nextBirthday', () => {
  it('finds this year when still ahead', () => {
    expect(nextBirthday('1960-12-24', '2026-12-18')).toEqual({ date: '2026-12-24', daysUntil: 6, turning: 66 });
  });
  it('rolls to next year once passed', () => {
    expect(nextBirthday('1990-03-14', '2026-12-18')).toEqual({ date: '2027-03-14', daysUntil: 86, turning: 37 });
  });
  it('counts today', () => {
    expect(nextBirthday('2000-12-18', '2026-12-18')).toMatchObject({ daysUntil: 0, turning: 26 });
  });
  it('moves 29 February to the 28th in non-leap years', () => {
    expect(nextBirthday('2000-02-29', '2027-01-10')?.date).toBe('2027-02-28');
    expect(nextBirthday('2000-02-29', '2028-01-10')?.date).toBe('2028-02-29');
  });
  it('leaves age out for placeholder years', () => {
    expect(nextBirthday('1900-05-01', '2026-12-18')?.turning).toBeNull();
  });
  it('rejects invalid dates', () => {
    expect(nextBirthday('nope')).toBeNull();
  });
});

describe('upcomingBirthdays', () => {
  it('filters to the window and sorts soonest first', () => {
    const people = [
      { name: 'A', birthday: '1990-12-30' },
      { name: 'B', birthday: '1990-12-20' },
      { name: 'C', birthday: '1990-06-01' },
      { name: 'D', birthday: null },
    ];
    expect(upcomingBirthdays(people, 14, '2026-12-18').map(x => x.person.name)).toEqual(['B', 'A']);
  });
});

describe('whenLabel', () => {
  it('reads naturally', () => {
    expect(whenLabel(0)).toBe('today');
    expect(whenLabel(1)).toBe('tomorrow');
    expect(whenLabel(9)).toBe('in 9 days');
  });
});
