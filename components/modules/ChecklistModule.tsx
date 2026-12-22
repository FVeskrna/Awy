import { todayKey } from '../../lib/localDate';
import { daysEndingOn, toggleHabitDay, withCompletedDates } from '../../lib/habits';
import React, { useId, useState, useEffect } from 'react';
import { format, parseISO } from 'date-fns';
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Circle, Flame, Plus, X, ListTodo, Check } from 'lucide-react';
import { ChecklistData, Habit } from '../../types';
import { habitService } from '../../services/habitService';
import { ModuleHeader } from '../ModuleHeader';

const DAYS_SHOWN = 7;

/** One habit: today's tick and its streak. Opens to a week of days that can be ticked after the fact. */
const HabitCard: React.FC<{ habit: Habit; onToggleDay: (day: string) => void; onDelete: () => void }> = ({ habit, onToggleDay, onDelete }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [weeksBack, setWeeksBack] = useState(0);
  const detailsId = useId();
  const today = todayKey();
  const days = daysEndingOn(today, DAYS_SHOWN * (weeksBack + 1)).slice(0, DAYS_SHOWN);
  const range = weeksBack === 0
    ? 'Last 7 days'
    : `${format(parseISO(days[0]), 'd MMM')} – ${format(parseISO(days[DAYS_SHOWN - 1]), 'd MMM')}`;
  const arrow = 'w-9 h-9 flex items-center justify-center rounded-lg text-workspace-secondary hover:text-workspace-accent hover:bg-workspace-selection transition-colors disabled:opacity-30 disabled:pointer-events-none';

  return (
    <div className="p-4 md:p-6 bg-white border border-workspace-border/50 rounded-2xl group shadow-sm hover:border-workspace-accent transition-colors">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <button onClick={() => onToggleDay(today)} aria-pressed={habit.completedToday} aria-label={`${habit.name}, today`} className={`p-3 rounded-xl transition-all shrink-0 ${habit.completedToday ? 'bg-workspace-accent text-white scale-110 shadow-lg shadow-workspace-accent/20' : 'bg-workspace-sidebar border border-workspace-border text-workspace-secondary hover:text-workspace-accent'}`}><CheckCircle2 size={24} /></button>
          <button
            onClick={() => { setIsOpen(!isOpen); setWeeksBack(0); }}
            aria-expanded={isOpen}
            aria-controls={detailsId}
            title={isOpen ? 'Hide past days' : 'Show past days'}
            className="flex-1 min-w-0 flex items-center gap-3 text-left"
          >
            <div className="flex-1 min-w-0"><h3 className={`font-black text-lg truncate uppercase tracking-tight ${habit.completedToday ? 'text-workspace-secondary line-through' : 'text-workspace-text'}`}>{habit.name}</h3><span className="text-orange-500 text-[10px] font-black uppercase tracking-widest flex items-center gap-1 mt-1"><Flame size={14} fill="currentColor" /> {habit.streak} Day Streak</span></div>
            <ChevronDown size={18} className={`shrink-0 text-workspace-secondary transition-transform duration-200 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
        <button onClick={onDelete} aria-label={`Delete ${habit.name}`} className="p-2 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-workspace-secondary hover:text-red-500 transition-all hover:bg-red-50 rounded-lg"><X size={16} /></button>
      </div>

      {isOpen && (
        <div id={detailsId} className="mt-4 pt-3 border-t border-workspace-border/40 animate-in fade-in duration-200">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-workspace-secondary tabular-nums">{range}</span>
            <div className="flex items-center">
              <button onClick={() => setWeeksBack(w => w + 1)} aria-label="Earlier days" className={arrow}><ChevronLeft size={16} /></button>
              <button onClick={() => setWeeksBack(w => w - 1)} disabled={weeksBack === 0} aria-label="Later days" className={arrow}><ChevronRight size={16} /></button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 md:gap-2">
            {days.map(day => {
              const date = parseISO(day);
              const done = habit.completedDates.includes(day);
              return (
                <button
                  key={day}
                  onClick={() => onToggleDay(day)}
                  aria-pressed={done}
                  aria-label={`${habit.name}, ${format(date, 'EEEE d MMMM')}`}
                  className={`h-12 rounded-lg border flex flex-col items-center justify-center transition-colors ${done
                    ? 'bg-workspace-accent border-workspace-accent text-white'
                    : `bg-workspace-sidebar text-workspace-secondary hover:border-workspace-accent hover:text-workspace-accent ${day === today ? 'border-workspace-accent' : 'border-workspace-border'}`}`}
                >
                  <span className="text-[10px] font-semibold leading-tight">{format(date, 'EEE')}</span>
                  <span className="text-sm font-bold leading-tight tabular-nums">{format(date, 'd')}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const ChecklistWidget: React.FC<{ isEditMode: boolean }> = ({ isEditMode }) => {
  const [data, setData] = useState<ChecklistData | null>(null);

  useEffect(() => {
    habitService.getData().then(setData);
  }, []);

  const onToggle = async (id: string, e: React.MouseEvent) => {
    if (isEditMode || !data) return;
    e.stopPropagation();
    const today = todayKey();
    const newItems = data.items.map(h => (h.id === id ? toggleHabitDay(h, today, today) : h));
    const newData = { ...data, items: newItems };
    setData(newData);
    await habitService.saveData(newData);
  };

  if (!data || data.items.length === 0) return <div className="h-full flex items-center justify-center opacity-40">Setup Checklist</div>;

  return (
    <div className="h-full flex flex-col justify-between" onClick={() => !isEditMode && (window.location.hash = '#checklist')}>
      <div className="space-y-2 overflow-hidden">
        {data.items.slice(0, 4).map(habit => (
          <div key={habit.id} className="flex items-center justify-between group">
            <button onClick={(e) => onToggle(habit.id, e)} className="flex items-center gap-3 flex-1 min-w-0">{habit.completedToday ? <CheckCircle2 size={18} className="text-workspace-accent" /> : <Circle size={18} className="text-workspace-border" />}<span className={`text-xs truncate ${habit.completedToday ? 'text-workspace-secondary line-through' : 'text-workspace-text'}`}>{habit.name}</span></button>
            {habit.streak > 0 && <div className="flex items-center gap-1 text-orange-500 font-bold text-[10px]"><Flame size={12} fill="currentColor" />{habit.streak}</div>}
          </div>
        ))}
      </div>
    </div>
  );
};

export const ChecklistApp: React.FC = () => {
  const [data, setData] = useState<ChecklistData>({ items: [] });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newName, setNewName] = useState('');

  useEffect(() => {
    habitService.getData().then(setData);
    const handleHash = () => {
      if (window.location.hash.includes('action=create')) {
        setIsModalOpen(true);
        history.replaceState(null, '', '#checklist');
      }
    };
    window.addEventListener('hashchange', handleHash);
    handleHash();
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const save = async (newItems: Habit[]) => {
    const newData = { ...data, items: newItems };
    setData(newData);
    await habitService.saveData(newData);
  };

  return (
    <div className="flex flex-col h-full bg-workspace-canvas animate-in fade-in duration-500 overflow-hidden">
      <ModuleHeader
        title="Checklist"
        subtitle={<>
          <span className="w-1.5 h-1.5 rounded-full bg-workspace-accent" /> Routine Mastery
        </>}
        icon={ListTodo}
        actionButton={
          <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 bg-workspace-accent text-white px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-workspace-accent/20 hover:brightness-110 active:scale-95 transition-all">
            <Plus size={16} strokeWidth={3} />
            <span>NEW HABIT</span>
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto p-4 md:p-12 bg-workspace-sidebar/10 no-scrollbar">
        <div className="max-w-3xl mx-auto space-y-4">
          {data.items.map(habit => (
            <HabitCard
              key={habit.id}
              habit={habit}
              onToggleDay={day => save(data.items.map(h => (h.id === habit.id ? toggleHabitDay(h, day, todayKey()) : h)))}
              onDelete={() => {
                if (window.confirm(`Delete "${habit.name}" and its history?`)) save(data.items.filter(h => h.id !== habit.id));
              }}
            />
          ))}
          {data.items.length === 0 && (
            <div className="text-center py-20 opacity-30 italic font-medium uppercase text-xs tracking-widest">No routines registered in this shell</div>
          )}
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-200" onClick={() => setIsModalOpen(false)}>
          <div className="w-full max-w-md bg-white border border-workspace-border rounded-[28px] p-8 shadow-2xl animate-in zoom-in-95" onClick={e => e.stopPropagation()}>
            <h2 className="text-[10px] font-black uppercase tracking-[0.2em] mb-6 text-workspace-secondary">Define New Protocol</h2>
            <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} placeholder="Habit name (e.g., Hydrate)" className="w-full px-5 py-4 bg-workspace-sidebar border border-workspace-border/40 rounded-2xl text-base font-bold outline-none mb-8 focus:border-workspace-accent focus:bg-white transition-all shadow-sm" />
            <div className="flex gap-4">
              <button onClick={() => setIsModalOpen(false)} className="flex-1 py-4 text-[11px] font-black uppercase tracking-widest text-workspace-secondary hover:text-red-500 transition-colors">Discard</button>
              <button
                onClick={() => { if (!newName.trim()) return; save([...data.items, withCompletedDates({ id: Math.random().toString(36).substr(2, 9), name: newName.trim() }, [], todayKey())]); setIsModalOpen(false); setNewName(''); }}
                className="flex-1 py-4 bg-workspace-text text-white rounded-2xl text-[11px] font-black uppercase tracking-widest hover:bg-workspace-accent transition-all shadow-xl shadow-workspace-text/10 flex items-center justify-center gap-2"
              >
                <Check size={16} strokeWidth={3} /> Commit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
