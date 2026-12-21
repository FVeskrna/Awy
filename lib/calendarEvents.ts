import { addMonths, format, isLeapYear, parseISO } from 'date-fns';
import { occurrencesInRange, Recurrence, toDay } from './recurrence';

/**
 * Everything in AWY that has a date, as calendar events for a date range (yyyy-MM-dd, inclusive).
 * Pure so it can be tested; the Calendar module feeds it data from the services.
 */

export type CalendarEventKind = 'task' | 'repeat' | 'birthday' | 'warranty' | 'worklog';

export interface CalendarEvent {
  id: string;
  kind: CalendarEventKind;
  date: string;
  title: string;
  detail?: string;
  hash: string;
  done?: boolean;
}

interface TaskInput { id: string; title: string; dueDate: string; status: string; category?: string; recurrence?: Recurrence | null; parentId?: string }
interface PersonInput { id: string; name: string; birthday?: string | null }
interface AssetInput { id: string; productName: string; purchaseDate: string | null; warrantyDurationMonths: number | string }
interface WorklogInput { date: string; duration_minutes: number; work_item: string | null }

export interface CalendarSources {
  tasks?: TaskInput[];
  people?: PersonInput[];
  assets?: AssetInput[];
  worklogs?: WorklogInput[];
}

const enc = encodeURIComponent;
const isClosed = (status: string) => status === 'done' || status === 'wont_do';

const minutesLabel = (m: number) => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`;
};

/** A birthday's date in a given year (29 Feb -> 28 Feb in non-leap years). */
function birthdayIn(year: number, birthday: string): string | null {
  const b = parseISO(birthday);
  if (Number.isNaN(b.getTime())) return null;
  const leapFix = b.getMonth() === 1 && b.getDate() === 29 && !isLeapYear(new Date(year, 0, 1));
  return toDay(new Date(year, b.getMonth(), leapFix ? 28 : b.getDate()));
}

export function buildCalendarEvents(src: CalendarSources, rangeStart: string, rangeEnd: string): CalendarEvent[] {
  const inRange = (d: string) => d >= rangeStart && d <= rangeEnd;
  const events: CalendarEvent[] = [];

  for (const t of src.tasks ?? []) {
    if (t.parentId || !t.dueDate) continue;
    const done = isClosed(t.status);
    if (inRange(t.dueDate)) {
      events.push({ id: `task:${t.id}`, kind: 'task', date: t.dueDate, title: t.title, detail: t.category, hash: `#tasks?id=${enc(t.id)}`, done });
    }
    // Preview future repeats of an open recurring task (they become real tasks when it's completed).
    if (t.recurrence && !done) {
      for (const d of occurrencesInRange(t.recurrence, t.dueDate, rangeStart, rangeEnd)) {
        events.push({ id: `repeat:${t.id}:${d}`, kind: 'repeat', date: d, title: t.title, detail: 'Repeats', hash: `#tasks?id=${enc(t.id)}` });
      }
    }
  }

  const startYear = parseISO(rangeStart).getFullYear();
  const endYear = parseISO(rangeEnd).getFullYear();
  for (const p of src.people ?? []) {
    if (!p.birthday) continue;
    const birthYear = parseISO(p.birthday).getFullYear();
    for (let y = startYear; y <= endYear; y++) {
      const d = birthdayIn(y, p.birthday);
      if (!d || !inRange(d)) continue;
      const turning = birthYear > 1900 && birthYear < y ? y - birthYear : null;
      events.push({
        id: `birthday:${p.id}:${y}`, kind: 'birthday', date: d,
        title: `${p.name}’s birthday`, detail: turning ? `Turns ${turning}` : undefined,
        hash: `#gifts?person=${enc(p.id)}`,
      });
    }
  }

  for (const a of src.assets ?? []) {
    const months = Number(a.warrantyDurationMonths);
    if (!a.purchaseDate || !months) continue;
    const purchased = parseISO(a.purchaseDate);
    if (Number.isNaN(purchased.getTime())) continue;
    const ends = toDay(addMonths(purchased, months));
    if (inRange(ends)) {
      events.push({ id: `warranty:${a.id}`, kind: 'warranty', date: ends, title: `Warranty ends: ${a.productName}`, detail: `Bought ${format(purchased, 'd MMM yyyy')}`, hash: '#asset' });
    }
  }

  const perDay = new Map<string, { minutes: number; items: Set<string> }>();
  for (const l of src.worklogs ?? []) {
    if (!inRange(l.date)) continue;
    const day = perDay.get(l.date) ?? { minutes: 0, items: new Set<string>() };
    day.minutes += l.duration_minutes || 0;
    if (l.work_item) day.items.add(l.work_item);
    perDay.set(l.date, day);
  }
  for (const [date, { minutes, items }] of perDay) {
    if (!minutes) continue;
    events.push({ id: `worklog:${date}`, kind: 'worklog', date, title: `Logged ${minutesLabel(minutes)}`, detail: [...items].join(', ') || undefined, hash: `#worklog?date=${enc(date)}` });
  }

  const order: Record<CalendarEventKind, number> = { birthday: 0, task: 1, repeat: 2, warranty: 3, worklog: 4 };
  return events.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || Number(!!a.done) - Number(!!b.done) || a.title.localeCompare(b.title));
}

/** Events keyed by day. */
export function eventsByDay(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    const list = map.get(e.date) ?? [];
    list.push(e);
    map.set(e.date, list);
  }
  return map;
}
