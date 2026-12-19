import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Flame } from 'lucide-react';
import { format, isToday, isPast, parseISO, isTomorrow } from 'date-fns';
import { taskService } from '../../services/taskService';
import { habitService } from '../../services/habitService';
import { mentalLoadService } from '../../services/mentalLoadService';
import { worklogService } from '../../services/worklogService';
import { useAuth } from '../../services/authContext';
import { ChecklistData, Task, TaskPriority } from '../../types';
import { withNextOccurrences } from '../../lib/recurrence';
import { upcomingBirthdays, whenLabel } from '../../lib/birthdays';
import { useGifts } from '../modules/gifts/hooks/useGifts';
import { Cake } from 'lucide-react';

const newTaskId = () => `TASK-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().replace(/-/g, '').slice(0, 12) : Math.random().toString(36).slice(2, 14)}`;

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
const PRIORITY_LABEL: Record<TaskPriority, string | null> = { high: 'Urgent', medium: 'High', low: null };

const isOpen = (t: Task) => t.status !== 'done' && t.status !== 'wont_do' && !t.completed;

function dueLabel(due?: string): { text: string; overdue: boolean } | null {
  if (!due) return null;
  try {
    const d = parseISO(due);
    if (isToday(d)) return { text: 'Today', overdue: false };
    if (isTomorrow(d)) return { text: 'Tomorrow', overdue: false };
    if (isPast(d)) return { text: format(d, 'd MMM'), overdue: true };
    return { text: format(d, 'd MMM'), overdue: false };
  } catch {
    return null;
  }
}

const Section: React.FC<{ title: string; link?: { label: string; hash: string }; children: React.ReactNode }> = ({ title, link, children }) => (
  <section className="flex flex-col gap-2.5">
    <div className="flex items-baseline justify-between px-1">
      <h2 className="text-xl font-bold text-workspace-text">{title}</h2>
      {link && (
        <a href={link.hash} className="text-[15px] font-semibold text-workspace-accent active:opacity-60">{link.label}</a>
      )}
    </div>
    {children}
  </section>
);

export const TodayScreen: React.FC = () => {
  const { user } = useAuth();
  const { recipients } = useGifts();
  const birthdays = useMemo(() => upcomingBirthdays(recipients, 14), [recipients]);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [habits, setHabits] = useState<ChecklistData | null>(null);
  const [energy, setEnergy] = useState<{ level: number; at: number } | null>(null);
  const [minutesLogged, setMinutesLogged] = useState<number | null>(null);
  const [justDone, setJustDone] = useState<Set<string>>(new Set());

  const todayKey = format(new Date(), 'yyyy-MM-dd');

  useEffect(() => {
    taskService.getAll().then(setTasks).catch(() => setTasks([]));
    habitService.getData().then(setHabits).catch(() => setHabits({ lastResetDate: todayKey, items: [] }));
    mentalLoadService.getEntries().then(entries => {
      const last = entries[entries.length - 1];
      if (last && isToday(new Date(last.timestamp))) setEnergy({ level: last.level, at: last.timestamp });
    }).catch(() => {});
    worklogService.getLogs(todayKey)
      .then(logs => setMinutesLogged(logs.reduce((n, l) => n + (l.duration_minutes || 0), 0)))
      .catch(() => setMinutesLogged(0));
  }, [user?.uid, todayKey]);

  // Focused tasks first, then by priority, then by due date. Ticked rows stay visible until reload.
  const focus = useMemo(() => {
    if (!tasks) return [];
    return tasks
      .filter(t => !t.parentId && (isOpen(t) || justDone.has(t.id)))
      .sort((a, b) =>
        Number(b.isFocused) - Number(a.isFocused) ||
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
        (a.dueDate || '9999').localeCompare(b.dueDate || '9999')
      )
      .slice(0, 5);
  }, [tasks, justDone]);
  const openCount = tasks ? tasks.filter(t => !t.parentId && isOpen(t)).length : 0;

  const toggleTask = (task: Task) => {
    if (navigator.vibrate) navigator.vibrate(8);
    const done = isOpen(task);
    const updated: Task = done
      ? { ...task, status: 'done', completed: true }
      : { ...task, status: 'todo', completed: false };
    // A repeating task schedules its next occurrence when completed.
    const [saved, ...spawned] = withNextOccurrences([task], [updated], newTaskId);
    setTasks(prev => prev ? [...prev.map(t => (t.id === task.id ? saved : t)), ...spawned] : prev);
    setJustDone(prev => {
      const next = new Set(prev);
      if (done) next.add(task.id); else next.delete(task.id);
      return next;
    });
    // saveAll upserts, so sending these tasks updates just those rows.
    taskService.saveAll([saved, ...spawned]);
  };

  const toggleHabit = (id: string) => {
    if (!habits) return;
    if (navigator.vibrate) navigator.vibrate(8);
    const items = habits.items.map(h => {
      if (h.id !== id) return h;
      const completing = !h.completedToday;
      return {
        ...h,
        completedToday: completing,
        lastCompletedDate: completing ? todayKey : h.lastCompletedDate,
        streak: completing ? h.streak + 1 : Math.max(0, h.streak - 1),
      };
    });
    const next = { ...habits, items };
    setHabits(next);
    habitService.saveData(next);
  };

  const logEnergy = (level: number) => {
    if (navigator.vibrate) navigator.vibrate(8);
    const timestamp = Date.now();
    setEnergy({ level, at: timestamp });
    mentalLoadService.logEntry({ level, note: '', chips: [], timestamp });
  };

  return (
    <div className="min-h-full bg-[#F7F8FA] px-4 pt-safe pb-8">
      <header className="flex items-end justify-between pt-5 pb-5 px-1">
        <div>
          <p className="text-[15px] font-semibold text-[#5C6169]">{format(new Date(), 'EEEE, d MMMM')}</p>
          <h1 className="text-[34px] leading-tight font-extrabold tracking-tight text-workspace-text">Today</h1>
        </div>
        <a
          href="#profile"
          aria-label="Account"
          className="w-11 h-11 rounded-full bg-workspace-selection text-workspace-accent font-bold flex items-center justify-center overflow-hidden active:opacity-70"
        >
          {user?.photoURL
            ? <img src={user.photoURL} alt="" className="w-full h-full object-cover" />
            : (user?.displayName || user?.email || '?').charAt(0).toUpperCase()}
        </a>
      </header>

      <div className="flex flex-col gap-6">
        <section className="bg-white rounded-2xl p-4 flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-workspace-text">How’s your energy?</h2>
            {energy && <span className="text-[13px] text-[#5C6169] shrink-0">Logged {format(energy.at, 'HH:mm')}</span>}
          </div>
          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Energy level, 1 low to 5 high">
            {[1, 2, 3, 4, 5].map(level => {
              const active = energy?.level === level;
              return (
                <button
                  key={level}
                  onClick={() => logEnergy(level)}
                  aria-pressed={active}
                  className={`h-11 rounded-xl text-base font-semibold transition-transform active:scale-95 ${
                    active ? 'bg-workspace-accent text-white' : 'bg-white border border-workspace-border text-workspace-text'
                  }`}
                >
                  {level}
                </button>
              );
            })}
          </div>
        </section>

        <Section title="Focus" link={{ label: openCount > 0 ? `All ${openCount}` : 'All tasks', hash: '#tasks' }}>
          <div className="bg-white rounded-2xl overflow-hidden">
            {tasks === null && <div className="h-14 px-4 flex items-center text-[15px] text-[#5C6169]">Loading…</div>}
            {tasks !== null && focus.length === 0 && (
              <div className="px-4 py-4 text-[15px] text-[#5C6169]">Nothing open. Use + to capture a task.</div>
            )}
            {focus.map((task, i) => {
              const done = !isOpen(task);
              const due = dueLabel(task.dueDate);
              const prio = PRIORITY_LABEL[task.priority];
              return (
                <div key={task.id} className={`flex items-center gap-1 pr-2 min-h-[56px] ${i > 0 ? 'border-t border-[#ECEEF1]' : ''}`}>
                  <button
                    onClick={() => toggleTask(task)}
                    aria-label={done ? `Mark "${task.title}" as not done` : `Complete "${task.title}"`}
                    className="w-12 h-14 flex items-center justify-center shrink-0"
                  >
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                      done ? 'bg-workspace-accent' : 'border-2 border-[#C4C8CE]'
                    }`}>
                      {done && <Check size={14} strokeWidth={3} className="text-white" />}
                    </span>
                  </button>
                  <a href="#tasks" className="flex-1 min-w-0 py-2.5 flex items-center gap-2">
                    <span className="flex-1 min-w-0">
                      <span className={`block text-base font-medium truncate ${done ? 'line-through text-[#8A8F96]' : 'text-workspace-text'}`}>{task.title}</span>
                      {(due || task.category) && !done && (
                        <span className={`block text-[13px] truncate ${due?.overdue ? 'text-red-600 font-semibold' : 'text-[#5C6169]'}`}>
                          {[due?.overdue ? `Overdue · ${due.text}` : due?.text, task.category].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                    {prio && !done && (
                      <span className={`shrink-0 text-[13px] font-bold px-2 py-0.5 rounded-md ${
                        task.priority === 'high' ? 'text-[#C2410C] bg-[#FFF1E8]' : 'text-[#A16207] bg-[#FFF6DB]'
                      }`}>{prio}</span>
                    )}
                  </a>
                </div>
              );
            })}
          </div>
        </Section>

        {birthdays.length > 0 && (
          <Section title="Coming up" link={{ label: 'Calendar', hash: '#calendar' }}>
            <div className="bg-white rounded-2xl overflow-hidden">
              {birthdays.map(({ person, next }, i) => (
                <a key={person.id} href={`#gifts?person=${encodeURIComponent(person.id)}`} className={`flex items-center gap-3 min-h-[56px] px-4 active:bg-[#F1F2F4] ${i > 0 ? 'border-t border-[#ECEEF1]' : ''}`}>
                  <span className="w-9 h-9 rounded-full bg-[#FDECEF] text-[#BE123C] flex items-center justify-center shrink-0"><Cake size={18} /></span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-base font-medium text-workspace-text truncate">{person.name}’s birthday</span>
                    <span className={`block text-[13px] ${next.daysUntil <= 3 ? 'text-[#BE123C] font-semibold' : 'text-[#5C6169]'}`}>
                      {whenLabel(next.daysUntil)}{next.turning ? ` · turns ${next.turning}` : ''}{person.ideas.length ? ` · ${person.ideas.length} gift ${person.ideas.length === 1 ? 'idea' : 'ideas'}` : ''}
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-[#8A8F96] shrink-0" />
                </a>
              ))}
            </div>
          </Section>
        )}

        <Section title="Habits" link={{ label: 'Edit', hash: '#checklist' }}>
          {habits === null && <div className="text-[15px] text-[#5C6169] px-1">Loading…</div>}
          {habits !== null && habits.items.length === 0 && (
            <a href="#checklist" className="bg-white rounded-2xl px-4 py-4 text-[15px] text-[#5C6169] flex items-center justify-between">
              No habits yet. Add one in Checklist. <ChevronRight size={18} className="text-[#8A8F96]" />
            </a>
          )}
          {habits !== null && habits.items.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {habits.items.map(h => (
                <button
                  key={h.id}
                  onClick={() => toggleHabit(h.id)}
                  aria-pressed={h.completedToday}
                  className={`h-11 px-4 rounded-full flex items-center gap-2 text-[15px] font-semibold transition-transform active:scale-95 ${
                    h.completedToday ? 'bg-[#E6F4EA] text-[#166534]' : 'bg-white border border-workspace-border text-workspace-text'
                  }`}
                >
                  {h.completedToday && <Check size={16} strokeWidth={3} />}
                  {h.name}
                  {h.streak > 0 && (
                    <span className={`flex items-center gap-0.5 ${h.completedToday ? 'text-[#166534]' : 'text-[#C2410C]'}`}>
                      <Flame size={14} />{h.streak}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </Section>

        <section className="bg-white rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-[#5C6169]">Logged today</p>
            <p className="text-2xl font-extrabold text-workspace-text">
              {minutesLogged === null ? '…' : minutesLogged === 0 ? 'Nothing yet' : worklogService.formatJiraTime(minutesLogged)}
            </p>
          </div>
          <a
            href="#worklog?action=log"
            className="h-11 px-5 rounded-xl bg-workspace-text text-white text-[15px] font-semibold flex items-center active:opacity-80"
          >
            Log work
          </a>
        </section>
      </div>
    </div>
  );
};
