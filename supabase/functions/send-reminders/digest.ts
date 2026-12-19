/**
 * Pure logic for the daily reminder: when to send it (in the user's time zone) and what it says.
 * No Deno or Supabase APIs here, so it's unit-tested with the app's Vitest setup (digest.test.ts).
 */

export interface ReminderPrefs {
  enabled: boolean;
  /** Local time of day, "HH:MM" (24h). */
  time: string;
  /** IANA time zone, e.g. "Europe/Prague". */
  timezone: string;
  tasks: boolean;
  birthdays: boolean;
}

export const DEFAULT_PREFS: ReminderPrefs = { enabled: false, time: '08:00', timezone: 'UTC', tasks: true, birthdays: true };

/** Days before a birthday on which it's mentioned. */
export const BIRTHDAY_NOTICE_DAYS = [7, 1, 0];

/** Don't send a summary more than this long after its time (e.g. after an outage). */
const LATEST_MINUTES_AFTER = 6 * 60;

export function normalisePrefs(raw: unknown): ReminderPrefs {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ReminderPrefs>;
  const time = typeof r.time === 'string' && /^\d{2}:\d{2}$/.test(r.time) ? r.time : DEFAULT_PREFS.time;
  let timezone = typeof r.timezone === 'string' && r.timezone ? r.timezone : DEFAULT_PREFS.timezone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  } catch {
    timezone = 'UTC';
  }
  return {
    enabled: r.enabled === true,
    time,
    timezone,
    tasks: r.tasks !== false,
    birthdays: r.birthdays !== false,
  };
}

/** Local calendar date ("yyyy-MM-dd") and time ("HH:MM") of `now` in `timeZone`. */
export function localParts(now: Date, timeZone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/** Whether this user's summary is due now, and for which local date. */
export function dueNow(prefs: ReminderPrefs, now: Date, lastSentOn: string | null): { due: boolean; localDate: string } {
  const local = localParts(now, prefs.timezone);
  if (!prefs.enabled) return { due: false, localDate: local.date };
  if (lastSentOn === local.date) return { due: false, localDate: local.date };
  const after = toMinutes(local.time) - toMinutes(prefs.time);
  return { due: after >= 0 && after <= LATEST_MINUTES_AFTER, localDate: local.date };
}

// ---------- content ----------

export interface DigestTask { title: string; due_date: string | null }
export interface DigestPerson { name: string; birthday: string | null }

function daysBetween(fromDay: string, toDay: string): number {
  const a = Date.UTC(+fromDay.slice(0, 4), +fromDay.slice(5, 7) - 1, +fromDay.slice(8, 10));
  const b = Date.UTC(+toDay.slice(0, 4), +toDay.slice(5, 7) - 1, +toDay.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Days until the next birthday from `today` (0 = today); 29 Feb counts as 28 Feb in other years. */
export function daysUntilBirthday(birthday: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}/.test(birthday)) return null;
  const month = birthday.slice(5, 7);
  const day = birthday.slice(8, 10);
  const year = +today.slice(0, 4);
  const onYear = (y: number) => `${y}-${month}-${month === '02' && day === '29' && !isLeap(y) ? '28' : day}`;
  let d = daysBetween(today, onYear(year));
  if (d < 0) d = daysBetween(today, onYear(year + 1));
  return d;
}

const listTitles = (titles: string[], max = 2) =>
  titles.length <= max ? titles.join(', ') : `${titles.slice(0, max).join(', ')} +${titles.length - max}`;

const whenPhrase = (days: number) => (days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);

/** The notification for one user, or null when there's nothing worth sending. */
export function buildDigest(input: { prefs: ReminderPrefs; localDate: string; tasks: DigestTask[]; people: DigestPerson[] }): { title: string; body: string } | null {
  const { prefs, localDate } = input;
  const lines: string[] = [];

  if (prefs.tasks) {
    const dueToday = input.tasks.filter(t => t.due_date === localDate);
    const overdue = input.tasks.filter(t => t.due_date && t.due_date < localDate);
    if (dueToday.length) {
      lines.push(`${dueToday.length} ${dueToday.length === 1 ? 'task' : 'tasks'} due today: ${listTitles(dueToday.map(t => t.title))}`);
    }
    if (overdue.length) lines.push(`${overdue.length} overdue`);
  }

  if (prefs.birthdays) {
    const soon = input.people
      .map(p => ({ name: p.name, days: p.birthday ? daysUntilBirthday(p.birthday, localDate) : null }))
      .filter((p): p is { name: string; days: number } => p.days !== null && BIRTHDAY_NOTICE_DAYS.includes(p.days))
      .sort((a, b) => a.days - b.days);
    for (const p of soon) lines.push(`${p.name}’s birthday ${whenPhrase(p.days)}`);
  }

  if (lines.length === 0) return null;
  return { title: 'Today in AWY', body: lines.join('\n') };
}
