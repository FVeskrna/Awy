import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDays, addMonths, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek,
} from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Repeat, Cake, ShieldAlert, Layers, CheckSquare } from 'lucide-react';
import { ModuleHeader } from '../../ModuleHeader';
import { useDevice } from '../../../hooks/useDevice';
import { taskService } from '../../../services/taskService';
import { assetService } from '../../../services/assetService';
import { worklogService } from '../../../services/worklogService';
import { useGifts } from '../gifts/hooks/useGifts';
import { buildCalendarEvents, CalendarEvent, CalendarEventKind, eventsByDay } from '../../../lib/calendarEvents';
import { toDay, todayStr } from '../../../lib/recurrence';
import { Asset, Task, Worklog } from '../../../types';

export const KIND_STYLE: Record<CalendarEventKind, { chip: string; dot: string; icon: React.ElementType; label: string }> = {
  task: { chip: 'bg-[#EDF3FF] text-[#1F5FCC]', dot: 'bg-workspace-accent', icon: CheckSquare, label: 'Task' },
  repeat: { chip: 'bg-white text-[#1F5FCC] border border-dashed border-[#9DBBF3]', dot: 'bg-[#9DBBF3]', icon: Repeat, label: 'Repeat' },
  birthday: { chip: 'bg-[#FDECEF] text-[#BE123C]', dot: 'bg-[#E11D48]', icon: Cake, label: 'Birthday' },
  warranty: { chip: 'bg-[#FFF6DB] text-[#92400E]', dot: 'bg-[#D97706]', icon: ShieldAlert, label: 'Warranty' },
  worklog: { chip: 'bg-[#F1ECFE] text-[#5B21B6]', dot: 'bg-[#7C3AED]', icon: Layers, label: 'Work log' },
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const newTaskId = () => `TASK-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '').slice(0, 12) : Math.random().toString(36).slice(2, 14)}`;

/** Loads the dated data the calendar shows. Each source is optional: a failure leaves it out. */
export function useCalendarSources() {
  const { recipients } = useGifts();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [worklogs, setWorklogs] = useState<Worklog[]>([]);

  const reloadTasks = useCallback(() => taskService.getAll().then(setTasks).catch(() => {}), []);
  useEffect(() => {
    reloadTasks();
    assetService.getAssets().then(setAssets).catch(() => setAssets([]));
    worklogService.getRecentLogs(400).then(setWorklogs).catch(() => setWorklogs([]));
  }, [reloadTasks]);

  return { sources: { tasks, people: recipients, assets, worklogs }, reloadTasks, setTasks };
}

const EventRow: React.FC<{ event: CalendarEvent }> = ({ event }) => {
  const style = KIND_STYLE[event.kind];
  const Icon = style.icon;
  return (
    <a href={event.hash} className="flex items-center gap-3 min-h-[52px] px-3 rounded-xl hover:bg-workspace-sidebar active:bg-[#F1F2F4]">
      <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${style.chip}`}><Icon size={16} /></span>
      <span className="flex-1 min-w-0">
        <span className={`block text-[15px] font-semibold truncate ${event.done ? 'line-through text-[#8A8F96]' : 'text-workspace-text'}`}>{event.title}</span>
        <span className="block text-[13px] text-[#5C6169] truncate">{[style.label, event.detail].filter(Boolean).join(' · ')}</span>
      </span>
      <ChevronRight size={16} className="text-[#8A8F96] shrink-0" />
    </a>
  );
};

export const CalendarApp: React.FC = () => {
  const { isMobile } = useDevice();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState(todayStr());
  const [newTitle, setNewTitle] = useState('');
  const { sources, reloadTasks, setTasks } = useCalendarSources();

  const gridStart = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days = useMemo(() => {
    const out: Date[] = [];
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) out.push(d);
    return out;
  }, [gridStart.getTime(), gridEnd.getTime()]);

  const byDay = useMemo(
    () => eventsByDay(buildCalendarEvents(sources, toDay(gridStart), toDay(gridEnd))),
    [sources, gridStart.getTime(), gridEnd.getTime()]
  );
  const today = todayStr();
  const selectedEvents = byDay.get(selected) ?? [];

  const goTo = (m: Date) => setMonth(startOfMonth(m));
  const goToday = () => { goTo(new Date()); setSelected(todayStr()); };

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const task: Task = {
      id: newTaskId(), title, dueDate: selected, priority: 'low', status: 'todo', completed: false,
      estimate: '30m', isFocused: false, createdAt: Date.now(),
    };
    setTasks(prev => [...prev, task]);
    setNewTitle('');
    await taskService.saveAll([task]);
    reloadTasks();
  };

  const monthNav = (
    <div className="flex items-center gap-1">
      <button onClick={() => goTo(addMonths(month, -1))} aria-label="Previous month" className="w-10 h-10 rounded-xl flex items-center justify-center text-workspace-secondary hover:bg-workspace-sidebar hover:text-workspace-text"><ChevronLeft size={20} /></button>
      <span className="min-w-[140px] text-center text-[15px] font-bold text-workspace-text" aria-live="polite">{format(month, 'MMMM yyyy')}</span>
      <button onClick={() => goTo(addMonths(month, 1))} aria-label="Next month" className="w-10 h-10 rounded-xl flex items-center justify-center text-workspace-secondary hover:bg-workspace-sidebar hover:text-workspace-text"><ChevronRight size={20} /></button>
      <button onClick={goToday} className="ml-1 h-9 px-3 rounded-xl border border-workspace-border text-sm font-semibold text-workspace-text hover:border-workspace-accent">Today</button>
    </div>
  );

  const dayPanel = (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2 px-1">
        <h2 className="text-lg font-bold text-workspace-text">{format(parseISO(selected), 'EEEE, d MMMM')}</h2>
        {selected === today && <span className="text-[13px] font-semibold text-workspace-accent">Today</span>}
      </div>
      {selectedEvents.length === 0 ? (
        <p className="px-1 text-[15px] text-[#5C6169]">Nothing on this day.</p>
      ) : (
        <div className="flex flex-col">{selectedEvents.map(ev => <EventRow key={ev.id} event={ev} />)}</div>
      )}
      <form onSubmit={addTask} className="flex gap-2 mt-1">
        <label className="sr-only" htmlFor="calendar-new-task">New task on {format(parseISO(selected), 'd MMMM')}</label>
        <input
          id="calendar-new-task"
          value={newTitle}
          onChange={e => setNewTitle(e.target.value)}
          placeholder={`Add a task on ${format(parseISO(selected), 'd MMM')}`}
          className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-workspace-border bg-white text-[15px] outline-none focus:border-workspace-accent"
        />
        <button type="submit" disabled={!newTitle.trim()} aria-label="Add task" className="w-11 h-11 rounded-xl bg-workspace-accent text-white flex items-center justify-center disabled:opacity-40"><Plus size={20} strokeWidth={2.6} /></button>
      </form>
    </div>
  );

  const grid = (
    <div className="flex flex-col">
      <div className="grid grid-cols-7 mb-1">
        {WEEKDAYS.map(d => <div key={d} className="text-center text-xs font-semibold text-[#5C6169] py-1">{isMobile ? d[0] : d}</div>)}
      </div>
      <div className="grid grid-cols-7 border-t border-l border-workspace-border/60" role="grid" aria-label={format(month, 'MMMM yyyy')}>
        {days.map(d => {
          const key = toDay(d);
          const events = byDay.get(key) ?? [];
          const inMonth = isSameMonth(d, month);
          const isSel = key === selected;
          const isToday = key === today;
          return (
            <button
              key={key}
              role="gridcell"
              aria-selected={isSel}
              aria-label={`${format(d, 'd MMMM')}${events.length ? `, ${events.length} ${events.length === 1 ? 'item' : 'items'}` : ''}`}
              onClick={() => setSelected(key)}
              className={`text-left border-r border-b border-workspace-border/60 flex flex-col gap-1 transition-colors ${
                isMobile ? 'h-14 p-1 items-center' : 'h-[112px] p-1.5'
              } ${isSel ? 'bg-workspace-selection' : inMonth ? 'bg-white hover:bg-workspace-sidebar' : 'bg-workspace-sidebar/60'}`}
            >
              <span className={`text-[13px] font-semibold w-7 h-7 flex items-center justify-center rounded-full shrink-0 ${
                isToday ? 'bg-workspace-accent text-white' : inMonth ? 'text-workspace-text' : 'text-[#9AA0A8]'
              }`}>{d.getDate()}</span>
              {isMobile ? (
                <span className="flex gap-0.5" aria-hidden="true">
                  {events.slice(0, 3).map(ev => <span key={ev.id} className={`w-1.5 h-1.5 rounded-full ${KIND_STYLE[ev.kind].dot}`} />)}
                </span>
              ) : (
                <span className="flex flex-col gap-0.5 w-full min-w-0" aria-hidden="true">
                  {events.slice(0, 3).map(ev => (
                    <span key={ev.id} className={`block truncate text-[11px] font-semibold leading-tight px-1.5 py-0.5 rounded ${KIND_STYLE[ev.kind].chip} ${ev.done ? 'line-through opacity-60' : ''}`}>{ev.title}</span>
                  ))}
                  {events.length > 3 && <span className="text-[11px] font-semibold text-[#5C6169] px-1">+{events.length - 3} more</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 px-1" aria-label="Legend">
        {(Object.keys(KIND_STYLE) as CalendarEventKind[]).map(k => (
          <span key={k} className="flex items-center gap-1.5 text-xs text-[#5C6169]"><span className={`w-2 h-2 rounded-full ${KIND_STYLE[k].dot}`} />{KIND_STYLE[k].label}</span>
        ))}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-workspace-canvas">
      <ModuleHeader title="Calendar" subtitle={format(month, 'MMMM yyyy')} icon={CalendarDays} actionButton={isMobile ? undefined : monthNav}>
        {isMobile ? monthNav : undefined}
      </ModuleHeader>
      {isMobile ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pt-3 pb-8 flex flex-col gap-5">
          {grid}
          {dayPanel}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex">
          <div className="flex-1 min-w-0 overflow-y-auto p-6">{grid}</div>
          <aside className="w-[340px] shrink-0 border-l border-workspace-border/40 overflow-y-auto p-5 bg-white">{dayPanel}</aside>
        </div>
      )}
    </div>
  );
};
