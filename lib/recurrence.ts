import { addDays, addMonths, addYears, differenceInCalendarDays, format, getDaysInMonth, parseISO, startOfWeek } from 'date-fns';

/**
 * Repeating tasks. A task carries a rule; when it's completed, the series moves on to a new task
 * with the next due date (see spawnNextOccurrence). Dates are local calendar days, "yyyy-MM-dd".
 */

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Recurrence {
  freq: Frequency;
  /** Every N days/weeks/months/years. */
  interval: number;
  /** Weekly only: days of the week, 0 = Sunday … 6 = Saturday. */
  weekdays?: number[];
  /** Monthly only: the intended day of the month, so the 31st returns after shorter months. */
  monthDay?: number;
}

export type RepeatPreset = 'never' | 'daily' | 'weekdays' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export const REPEAT_PRESETS: { id: RepeatPreset; label: string }[] = [
  { id: 'never', label: 'Never' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekdays', label: 'Weekdays' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'biweekly', label: 'Every 2 weeks' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
];

const DAY = 'yyyy-MM-dd';
export const toDay = (d: Date) => format(d, DAY);
const fromDay = (s: string) => parseISO(s);
export const todayStr = () => toDay(new Date());

/** Builds a rule for a preset, anchored on the task's due date (its weekday / day of month). */
export function ruleForPreset(preset: RepeatPreset, anchorDay: string): Recurrence | null {
  const anchor = fromDay(anchorDay);
  switch (preset) {
    case 'never': return null;
    case 'daily': return { freq: 'daily', interval: 1 };
    case 'weekdays': return { freq: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] };
    case 'weekly': return { freq: 'weekly', interval: 1, weekdays: [anchor.getDay()] };
    case 'biweekly': return { freq: 'weekly', interval: 2, weekdays: [anchor.getDay()] };
    case 'monthly': return { freq: 'monthly', interval: 1, monthDay: anchor.getDate() };
    case 'yearly': return { freq: 'yearly', interval: 1 };
  }
}

/** The preset a rule corresponds to, or null for a custom rule. */
export function presetOf(rule: Recurrence | null | undefined): RepeatPreset | null {
  if (!rule) return 'never';
  const days = [...(rule.weekdays ?? [])].sort().join(',');
  if (rule.freq === 'daily' && rule.interval === 1) return 'daily';
  if (rule.freq === 'weekly' && rule.interval === 1 && days === '1,2,3,4,5') return 'weekdays';
  if (rule.freq === 'weekly' && rule.interval === 1 && (rule.weekdays?.length ?? 0) <= 1) return 'weekly';
  if (rule.freq === 'weekly' && rule.interval === 2 && (rule.weekdays?.length ?? 0) <= 1) return 'biweekly';
  if (rule.freq === 'monthly' && rule.interval === 1) return 'monthly';
  if (rule.freq === 'yearly' && rule.interval === 1) return 'yearly';
  return null;
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** Human description, e.g. "Weekly on Mon, Thu", "Monthly on the 15th", "Every 3 days". */
export function describeRule(rule: Recurrence): string {
  const every = (unit: string) => (rule.interval === 1 ? null : `Every ${rule.interval} ${unit}`);
  switch (rule.freq) {
    case 'daily':
      return every('days') ?? 'Daily';
    case 'weekly': {
      const days = [...(rule.weekdays ?? [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      if (rule.interval === 1 && days.join(',') === '1,2,3,4,5') return 'Weekdays';
      const on = days.length ? ` on ${days.map(d => DAY_SHORT[d]).join(', ')}` : '';
      return (every('weeks') ?? 'Weekly') + on;
    }
    case 'monthly':
      return (every('months') ?? 'Monthly') + (rule.monthDay ? ` on the ${ordinal(rule.monthDay)}` : '');
    case 'yearly':
      return every('years') ?? 'Yearly';
  }
}

/** The next occurrence strictly after `from`. */
export function nextDueDate(rule: Recurrence, from: string): string {
  const base = fromDay(from);
  const interval = Math.max(1, Math.floor(rule.interval || 1));
  switch (rule.freq) {
    case 'daily':
      return toDay(addDays(base, interval));
    case 'weekly': {
      const days = rule.weekdays?.length ? rule.weekdays : [base.getDay()];
      const baseWeek = startOfWeek(base, { weekStartsOn: 1 });
      for (let i = 1; i <= 7 * interval + 7; i++) {
        const candidate = addDays(base, i);
        const weeksApart = Math.round(differenceInCalendarDays(startOfWeek(candidate, { weekStartsOn: 1 }), baseWeek) / 7);
        if (weeksApart % interval === 0 && days.includes(candidate.getDay())) return toDay(candidate);
      }
      return toDay(addDays(base, 7 * interval));
    }
    case 'monthly': {
      const next = addMonths(base, interval);
      const day = Math.min(rule.monthDay ?? base.getDate(), getDaysInMonth(next));
      return toDay(new Date(next.getFullYear(), next.getMonth(), day));
    }
    case 'yearly':
      return toDay(addYears(base, interval));
  }
}

/**
 * The next due date after completing an occurrence due on `due` (or today if it had none). Skips
 * dates that have already passed, so the new task isn't born overdue.
 */
export function nextDueAfterCompletion(rule: Recurrence, due: string | undefined, today = todayStr()): string {
  let next = nextDueDate(rule, due || today);
  for (let guard = 0; next <= today && guard < 1000; guard++) next = nextDueDate(rule, next);
  return next;
}

/** Occurrences after `firstDue`, within [rangeStart, rangeEnd] (inclusive), for previewing in a calendar. */
export function occurrencesInRange(rule: Recurrence, firstDue: string, rangeStart: string, rangeEnd: string, max = 62): string[] {
  const out: string[] = [];
  let d = firstDue;
  for (let guard = 0; guard < 2000 && out.length < max; guard++) {
    d = nextDueDate(rule, d);
    if (d > rangeEnd) break;
    if (d >= rangeStart) out.push(d);
  }
  return out;
}

// ---------- tasks ----------

interface RecurringTaskLike {
  id: string;
  status: string;
  completed?: boolean;
  dueDate: string;
  recurrence?: Recurrence | null;
  createdAt: number;
}

const isClosed = (t: { status: string }) => t.status === 'done' || t.status === 'wont_do';

/**
 * Applies an edit to a task list. If a recurring task went from open to done/won't do, the series
 * moves on: the closed task loses its rule (so re-opening and closing it again can't duplicate)
 * and a copy with the next due date is added.
 */
export function withNextOccurrences<T extends RecurringTaskLike>(before: T[], after: T[], makeId: () => string, today = todayStr()): T[] {
  const prev = new Map(before.map(t => [t.id, t]));
  const result: T[] = [];
  const spawned: T[] = [];
  for (const task of after) {
    const old = prev.get(task.id);
    if (task.recurrence && isClosed(task) && (!old || !isClosed(old))) {
      result.push({ ...task, recurrence: null });
      spawned.push({
        ...task,
        id: makeId(),
        status: 'todo',
        completed: false,
        dueDate: nextDueAfterCompletion(task.recurrence, task.dueDate, today),
        createdAt: Date.now(),
      });
    } else {
      result.push(task);
    }
  }
  return [...result, ...spawned];
}
