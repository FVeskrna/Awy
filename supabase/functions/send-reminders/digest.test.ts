import { describe, expect, it } from 'vitest';
import { buildDigest, daysUntilBirthday, dueNow, localParts, normalisePrefs, ReminderPrefs } from './digest';

const prefs: ReminderPrefs = { enabled: true, time: '08:00', timezone: 'Europe/Prague', tasks: true, birthdays: true };

describe('localParts', () => {
  it('converts to the user time zone, including across midnight', () => {
    // 23:30 UTC on 18 Dec is 00:30 on 19 Dec in Prague (UTC+1 in winter).
    expect(localParts(new Date('2026-12-18T23:30:00Z'), 'Europe/Prague')).toEqual({ date: '2026-12-19', time: '00:30' });
    expect(localParts(new Date('2026-12-18T23:30:00Z'), 'America/New_York')).toEqual({ date: '2026-12-18', time: '18:30' });
  });
});

describe('dueNow', () => {
  const at = (iso: string) => new Date(iso);
  it('is not due before the chosen time', () => {
    expect(dueNow(prefs, at('2026-12-19T06:50:00Z'), null).due).toBe(false); // 07:50 Prague
  });
  it('is due at or after the time, once per local day', () => {
    expect(dueNow(prefs, at('2026-12-19T07:05:00Z'), null)).toEqual({ due: true, localDate: '2026-12-19' }); // 08:05
    expect(dueNow(prefs, at('2026-12-19T07:05:00Z'), '2026-12-19').due).toBe(false);
    expect(dueNow(prefs, at('2026-12-19T07:05:00Z'), '2026-12-18').due).toBe(true);
  });
  it('gives up when more than 6 hours late', () => {
    expect(dueNow(prefs, at('2026-12-19T14:30:00Z'), null).due).toBe(false); // 15:30 Prague
  });
  it('is never due when disabled', () => {
    expect(dueNow({ ...prefs, enabled: false }, at('2026-12-19T07:05:00Z'), null).due).toBe(false);
  });
});

describe('normalisePrefs', () => {
  it('fills defaults and rejects bad values', () => {
    expect(normalisePrefs({ enabled: true, time: '7am', timezone: 'Mars/Base' })).toEqual({
      enabled: true, time: '08:00', timezone: 'UTC', tasks: true, birthdays: true,
    });
    expect(normalisePrefs(null).enabled).toBe(false);
  });
});

describe('daysUntilBirthday', () => {
  it('counts days to the next birthday', () => {
    expect(daysUntilBirthday('1960-12-26', '2026-12-19')).toBe(7);
    expect(daysUntilBirthday('1960-12-19', '2026-12-19')).toBe(0);
    expect(daysUntilBirthday('1960-12-18', '2026-12-19')).toBe(364);
  });
  it('handles 29 February', () => {
    expect(daysUntilBirthday('2000-02-29', '2027-02-27')).toBe(1);
  });
});

describe('buildDigest', () => {
  const localDate = '2026-12-19';
  it('summarises tasks due today and overdue', () => {
    const d = buildDigest({
      prefs, localDate, people: [],
      tasks: [
        { title: 'Pay rent', due_date: '2026-12-19' },
        { title: 'Weekly review', due_date: '2026-12-19' },
        { title: 'Call plumber', due_date: '2026-12-19' },
        { title: 'Send budget', due_date: '2026-12-15' },
        { title: 'Someday', due_date: null },
      ],
    });
    expect(d).toEqual({ title: 'Today in AWY', body: '3 tasks due today: Pay rent, Weekly review +1\n1 overdue' });
  });

  it('mentions birthdays 7 days before, the day before and on the day', () => {
    const d = buildDigest({
      prefs, localDate, tasks: [],
      people: [
        { name: 'Mom', birthday: '1960-12-26' },
        { name: 'Tomáš', birthday: '1992-12-20' },
        { name: 'Grandpa', birthday: '1940-12-22' },
        { name: 'No date', birthday: null },
      ],
    });
    expect(d?.body).toBe('Tomáš’s birthday tomorrow\nMom’s birthday in 7 days');
  });

  it('respects the task / birthday switches', () => {
    const tasks = [{ title: 'Pay rent', due_date: '2026-12-19' }];
    const people = [{ name: 'Mom', birthday: '1960-12-19' }];
    expect(buildDigest({ prefs: { ...prefs, tasks: false }, localDate, tasks, people })?.body).toBe('Mom’s birthday today');
    expect(buildDigest({ prefs: { ...prefs, birthdays: false }, localDate, tasks, people })?.body).toBe('1 task due today: Pay rent');
  });

  it('returns null when there is nothing to say', () => {
    expect(buildDigest({ prefs, localDate, tasks: [], people: [] })).toBeNull();
  });
});
