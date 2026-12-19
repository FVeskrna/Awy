import { describe, expect, it } from 'vitest';
import { buildCalendarEvents, eventsByDay } from './calendarEvents';

const range = ['2026-12-01', '2026-12-31'] as const;

describe('buildCalendarEvents', () => {
  it('includes tasks due in the range, marking finished ones', () => {
    const ev = buildCalendarEvents({
      tasks: [
        { id: 'a', title: 'Budget', dueDate: '2026-12-18', status: 'todo' },
        { id: 'b', title: 'Old', dueDate: '2026-12-02', status: 'done' },
        { id: 'c', title: 'Later', dueDate: '2027-01-05', status: 'todo' },
        { id: 'd', title: 'No date', dueDate: '', status: 'todo' },
        { id: 'e', title: 'Subtask', dueDate: '2026-12-10', status: 'todo', parentId: 'a' },
      ],
    }, ...range);
    expect(ev.map(e => [e.id, e.done])).toEqual([['task:b', true], ['task:a', false]]);
    expect(ev[1].hash).toBe('#tasks?id=a');
  });

  it('previews future repeats of open recurring tasks only', () => {
    const ev = buildCalendarEvents({
      tasks: [
        { id: 'w', title: 'Weekly review', dueDate: '2026-12-18', status: 'todo', recurrence: { freq: 'weekly', interval: 1, weekdays: [5] } },
        { id: 'x', title: 'Done series', dueDate: '2026-12-04', status: 'done', recurrence: { freq: 'weekly', interval: 1, weekdays: [5] } },
      ],
    }, ...range);
    expect(ev.filter(e => e.kind === 'repeat').map(e => e.date)).toEqual(['2026-12-25']);
  });

  it('adds birthdays for each year in the range, with age', () => {
    const ev = buildCalendarEvents({ people: [{ id: 'm', name: 'Mom', birthday: '1960-12-24' }, { id: 'n', name: 'No date' }] }, '2026-12-01', '2027-12-31');
    expect(ev.map(e => [e.date, e.detail])).toEqual([['2026-12-24', 'Turns 66'], ['2027-12-24', 'Turns 67']]);
    expect(ev[0].title).toBe('Mom’s birthday');
  });

  it('adds warranty end dates', () => {
    const ev = buildCalendarEvents({ assets: [{ id: 'd', productName: 'Dishwasher', purchaseDate: '2024-12-15', warrantyDurationMonths: 24 }] }, ...range);
    expect(ev.map(e => [e.date, e.title])).toEqual([['2026-12-15', 'Warranty ends: Dishwasher']]);
  });

  it('sums work log per day', () => {
    const ev = buildCalendarEvents({
      worklogs: [
        { date: '2026-12-16', duration_minutes: 120, work_item: 'AWY-1' },
        { date: '2026-12-16', duration_minutes: 80, work_item: 'AWY-2' },
        { date: '2026-11-30', duration_minutes: 60, work_item: 'OUT' },
      ],
    }, ...range);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ date: '2026-12-16', title: 'Logged 3h 20m', detail: 'AWY-1, AWY-2', hash: '#worklog?date=2026-12-16' });
  });

  it('orders by date, then birthdays before tasks', () => {
    const ev = buildCalendarEvents({
      tasks: [{ id: 't', title: 'Buy cake', dueDate: '2026-12-24', status: 'todo' }],
      people: [{ id: 'm', name: 'Mom', birthday: '1960-12-24' }],
    }, ...range);
    expect(ev.map(e => e.kind)).toEqual(['birthday', 'task']);
    expect(eventsByDay(ev).get('2026-12-24')).toHaveLength(2);
  });
});
