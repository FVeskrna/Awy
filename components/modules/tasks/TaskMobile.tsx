import React, { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../ui/BottomSheet';
import { Check, Pin, Brain, Trash2, Plus, CheckSquare, Repeat } from 'lucide-react';
import { RepeatPreset, REPEAT_PRESETS, describeRule, presetOf } from '../../../lib/recurrence';
import { findCategory } from '../../../lib/taskCategories';
import { addDays, format, isPast, isToday, isTomorrow, parseISO } from 'date-fns';
import { Task, TaskPriority, TaskStatus } from '../../../types';

// ---------- shared bits ----------

const PRIORITY_LABEL: Record<TaskPriority, string> = { low: 'Normal', medium: 'High', high: 'Urgent' };
const STATUS_LABEL: Record<TaskStatus, string> = { todo: 'To do', in_progress: 'In progress', done: 'Done', wont_do: 'Won’t do' };

export const isTaskClosed = (t: Task) => t.status === 'done' || t.status === 'wont_do';

function dueInfo(due?: string): { text: string; overdue: boolean } | null {
  if (!due) return null;
  try {
    const d = parseISO(due);
    if (isToday(d)) return { text: 'Today', overdue: false };
    if (isTomorrow(d)) return { text: 'Tomorrow', overdue: false };
    return { text: format(d, 'd MMM'), overdue: isPast(d) };
  } catch {
    return null;
  }
}

const chipClass = (active: boolean) =>
  `shrink-0 h-10 px-4 rounded-full text-[15px] font-semibold transition-transform active:scale-95 ${
    active ? 'bg-workspace-text text-white' : 'bg-white border border-workspace-border text-workspace-text'
  }`;

// ---------- list tabs (rendered in the pinned header) ----------

interface TaskTabsMobileProps {
  activeTab: string;
  categories: string[];
  onTab: (tab: string) => void;
  onAddCategory: () => void;
}

export const TaskTabsMobile: React.FC<TaskTabsMobileProps> = ({ activeTab, categories, onTab, onAddCategory }) => {
  const tabs = [
    { id: 'next', label: 'Next' },
    { id: 'someday', label: 'Someday' },
    { id: 'completed', label: 'Done' },
    ...categories.map(c => ({ id: c, label: c })),
  ];
  return (
    <>
      {tabs.map(t => (
        <button key={t.id} role="tab" aria-selected={activeTab === t.id} onClick={() => onTab(t.id)} className={chipClass(activeTab === t.id)}>
          {t.label}
        </button>
      ))}
      <button onClick={onAddCategory} aria-label="New category" className="shrink-0 w-10 h-10 rounded-full border border-dashed border-workspace-border text-[#5C6169] flex items-center justify-center">
        <Plus size={18} />
      </button>
    </>
  );
};

// ---------- list ----------

interface TaskListMobileProps {
  tasks: Task[];
  activeTab: string;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
}

export const TaskListMobile: React.FC<TaskListMobileProps> = ({ tasks, activeTab, onToggle, onOpen }) => {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F7F8FA] pt-3">
      {tasks.length === 0 ? (
        <div className="mx-4 mt-2 py-12 rounded-2xl bg-white flex flex-col items-center gap-3 text-center px-6">
          <CheckSquare size={32} className="text-[#C4C8CE]" />
          <p className="text-[15px] text-[#5C6169]">
            {activeTab === 'completed' ? 'Nothing finished here yet.' : 'No tasks here. Tap + to capture one.'}
          </p>
        </div>
      ) : (
        <div className="mx-4 mb-6 bg-white rounded-2xl overflow-hidden">
          {tasks.map((task, i) => {
            const closed = isTaskClosed(task);
            const due = dueInfo(task.dueDate);
            const meta = [
              task.recurrence && !closed ? describeRule(task.recurrence) : null,
              task.status === 'in_progress' ? 'In progress' : task.status === 'wont_do' ? 'Won’t do' : null,
              due && !closed ? (due.overdue ? `Overdue · ${due.text}` : due.text) : null,
              task.category,
              task.estimate && !closed ? task.estimate : null,
            ].filter(Boolean).join(' · ');
            return (
              <div key={task.id} className={`flex items-center min-h-[64px] ${i > 0 ? 'border-t border-[#ECEEF1]' : ''}`}>
                <button
                  onClick={() => onToggle(task)}
                  aria-label={closed ? `Reopen "${task.title}"` : `Complete "${task.title}"`}
                  className="w-12 self-stretch flex items-center justify-center shrink-0"
                >
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${closed ? 'bg-workspace-accent' : 'border-2 border-[#C4C8CE]'}`}>
                    {closed && <Check size={14} strokeWidth={3} className="text-white" />}
                  </span>
                </button>
                <button onClick={() => onOpen(task)} className="flex-1 min-w-0 flex items-center gap-2 py-3 pr-4 text-left">
                  <span className="flex-1 min-w-0">
                    <span className={`flex items-start gap-1.5 text-base font-medium leading-snug ${closed ? 'line-through text-[#8A8F96]' : 'text-workspace-text'}`}>
                      {task.isFocused && <Pin size={13} className="text-workspace-accent shrink-0 mt-1" fill="currentColor" aria-label="Pinned" />}
                      <span className="line-clamp-2">{task.title}</span>
                    </span>
                    {meta && (
                      <span className={`flex items-center gap-1 text-[13px] mt-0.5 truncate ${due?.overdue && !closed ? 'text-red-600 font-semibold' : 'text-[#5C6169]'}`}>{task.recurrence && !closed && <Repeat size={12} className="shrink-0" aria-label="Repeats" />}<span className="truncate">{meta}</span></span>
                    )}
                  </span>
                  {!closed && task.priority !== 'low' && (
                    <span className={`shrink-0 text-[13px] font-bold px-2 py-0.5 rounded-md ${
                      task.priority === 'high' ? 'text-[#C2410C] bg-[#FFF1E8]' : 'text-[#A16207] bg-[#FFF6DB]'
                    }`}>{PRIORITY_LABEL[task.priority]}</span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ---------- editor sheet ----------

export interface TaskDraft {
  title: string;
  priority: TaskPriority;
  dueDate: string;
  estimate: string;
  category?: string;
  status: TaskStatus;
  isFocused: boolean;
  repeat: RepeatPreset | 'custom';
}

interface TaskEditorSheetProps {
  open: boolean;
  task: Task | null; // null = new task
  defaultCategory?: string;
  categories: string[];
  onOpenChange: (open: boolean) => void;
  onSave: (draft: TaskDraft) => void;
  onDelete: (task: Task) => void;
  onFocus: (task: Task) => void;
  onCreateCategory: (name: string) => void;
}

export const TaskEditorSheet: React.FC<TaskEditorSheetProps> = ({
  open, task, defaultCategory, categories, onOpenChange, onSave, onDelete, onFocus, onCreateCategory,
}) => {
  const [draft, setDraft] = useState<TaskDraft>({ title: '', priority: 'low', dueDate: '', estimate: '', status: 'todo', isFocused: false, repeat: 'never' });
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setNewCategory(null);
    setDraft(task
      ? { title: task.title, priority: task.priority, dueDate: task.dueDate || '', estimate: task.estimate || '', category: task.category, status: task.status, isFocused: task.isFocused, repeat: presetOf(task.recurrence) ?? 'custom' }
      : { title: '', priority: 'low', dueDate: '', estimate: '', category: defaultCategory, status: 'todo', isFocused: false, repeat: 'never' });
  }, [open, task, defaultCategory]);

  const set = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => setDraft(d => ({ ...d, [key]: value }));
  const today = format(new Date(), 'yyyy-MM-dd');
  const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd');
  const customDue = !!draft.dueDate && draft.dueDate !== today && draft.dueDate !== tomorrow;

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!draft.title.trim()) return;
    onSave({ ...draft, title: draft.title.trim() });
  };

  const addCategory = () => {
    const name = newCategory?.trim();
    if (name) {
      // Reuse an existing category that differs only in capitals ("AWY" -> "Awy").
      const existing = findCategory(categories, name);
      if (!existing) onCreateCategory(name);
      set('category', existing ?? name);
    }
    setNewCategory(null);
  };

  const label = 'text-sm font-semibold text-[#5C6169]';

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} label={task ? 'Edit task' : 'New task'} initialFocusRef={task ? undefined : titleRef} className="max-h-[94dvh]">
          <div className="flex items-center justify-between px-3 shrink-0">
            <button type="button" onClick={() => onOpenChange(false)} className="h-11 px-2 text-base font-semibold text-workspace-accent">Cancel</button>
            <h2 className="text-[17px] font-bold text-workspace-text">{task ? 'Edit task' : 'New task'}</h2>
            <button onClick={() => submit()} disabled={!draft.title.trim()} className="h-11 px-2 text-base font-bold text-workspace-accent disabled:opacity-40">
              {task ? 'Save' : 'Add'}
            </button>
          </div>

          <form onSubmit={submit} className="flex-1 overflow-y-auto overscroll-contain px-5 pt-3 flex flex-col gap-5" style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))' }}>
            <label className="block">
              <span className="sr-only">Task</span>
              <textarea
                ref={titleRef}
                value={draft.title}
                onChange={e => set('title', e.target.value)}
                rows={2}
                placeholder="What needs doing?"
                enterKeyHint="done"
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
                className="w-full px-4 py-3 rounded-2xl border-2 border-workspace-border focus:border-workspace-accent outline-none text-lg leading-snug resize-none"
              />
            </label>

            {task && (
              <div className="flex flex-col gap-2.5">
                <span className={label}>Status</span>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Status">
                  {(Object.keys(STATUS_LABEL) as TaskStatus[]).map(s => (
                    <button type="button" key={s} role="radio" aria-checked={draft.status === s} onClick={() => set('status', s)}
                      className={`h-11 rounded-xl text-[15px] font-semibold ${draft.status === s ? 'bg-workspace-text text-white' : 'bg-white border border-workspace-border text-workspace-text'}`}>
                      {STATUS_LABEL[s]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <span className={label}>Priority</span>
              <div className="grid grid-cols-3 p-1 rounded-xl bg-[#F1F2F4]" role="radiogroup" aria-label="Priority">
                {(['low', 'medium', 'high'] as TaskPriority[]).map(p => (
                  <button type="button" key={p} role="radio" aria-checked={draft.priority === p} onClick={() => set('priority', p)}
                    className={`h-10 rounded-lg text-[15px] font-semibold ${draft.priority === p ? 'bg-white shadow-sm text-workspace-text' : 'text-[#3B4049]'}`}>
                    {PRIORITY_LABEL[p]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <span className={label}>Due</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => set('dueDate', '')} className={chipClass(!draft.dueDate)}>No date</button>
                <button type="button" onClick={() => set('dueDate', today)} className={chipClass(draft.dueDate === today)}>Today</button>
                <button type="button" onClick={() => set('dueDate', tomorrow)} className={chipClass(draft.dueDate === tomorrow)}>Tomorrow</button>
                <label className={`${chipClass(customDue)} relative flex items-center`}>
                  {customDue ? format(parseISO(draft.dueDate), 'd MMM') : 'Pick date'}
                  <input type="date" value={draft.dueDate} onChange={e => set('dueDate', e.target.value)} aria-label="Pick a due date" className="absolute inset-0 opacity-0" />
                </label>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <span className={label}>Repeat</span>
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5" role="radiogroup" aria-label="Repeat">
                {REPEAT_PRESETS.map(p => (
                  <button type="button" key={p.id} role="radio" aria-checked={draft.repeat === p.id} onClick={() => set('repeat', p.id)} className={chipClass(draft.repeat === p.id)}>
                    {p.label}
                  </button>
                ))}
                {draft.repeat === 'custom' && task?.recurrence && (
                  <button type="button" role="radio" aria-checked className={chipClass(true)}>{describeRule(task.recurrence)}</button>
                )}
              </div>
              {draft.repeat !== 'never' && !draft.dueDate && <span className="text-[13px] text-[#5C6169]">Starts today; finishing it schedules the next one.</span>}
            </div>

            <label className="flex items-center justify-between gap-3 min-h-[52px] px-4 rounded-2xl border border-workspace-border">
              <span className="text-base text-workspace-text">Estimate</span>
              <input value={draft.estimate} onChange={e => set('estimate', e.target.value)} placeholder="30m" className="w-28 text-right bg-transparent outline-none text-base font-semibold text-workspace-text placeholder:text-[#8A8F96]" />
            </label>

            <div className="flex flex-col gap-2.5">
              <span className={label}>Category</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => set('category', undefined)} className={chipClass(!draft.category)}>None</button>
                {categories.map(c => (
                  <button type="button" key={c} onClick={() => set('category', c)} className={chipClass(draft.category === c)}>{c}</button>
                ))}
                {newCategory === null ? (
                  <button type="button" onClick={() => setNewCategory('')} className="shrink-0 h-10 px-4 rounded-full border border-dashed border-workspace-border text-[15px] font-semibold text-[#5C6169]">+ New</button>
                ) : (
                  <span className="flex gap-2 w-full">
                    <input
                      autoFocus
                      value={newCategory}
                      onChange={e => setNewCategory(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCategory(); } }}
                      placeholder="Category name"
                      aria-label="New category name"
                      className="flex-1 min-w-0 h-10 px-4 rounded-full border-2 border-workspace-accent outline-none text-base"
                    />
                    <button type="button" onClick={addCategory} className="h-10 px-4 rounded-full bg-workspace-text text-white text-[15px] font-semibold">Add</button>
                  </span>
                )}
              </div>
            </div>

            {task && (
              <div className="flex flex-col rounded-2xl border border-workspace-border overflow-hidden">
                <button type="button" onClick={() => set('isFocused', !draft.isFocused)} className="flex items-center gap-3 min-h-[52px] px-4 text-base text-workspace-text border-b border-workspace-border">
                  <Pin size={18} className="text-workspace-accent" fill={draft.isFocused ? 'currentColor' : 'none'} />
                  <span className="flex-1 text-left">{draft.isFocused ? 'Pinned to top' : 'Pin to top'}</span>
                  {draft.isFocused && <Check size={18} className="text-workspace-accent" />}
                </button>
                <button type="button" onClick={() => onFocus(task)} className="flex items-center gap-3 min-h-[52px] px-4 text-base text-workspace-text border-b border-workspace-border">
                  <Brain size={18} className="text-workspace-accent" />
                  <span className="flex-1 text-left">Start a focus session</span>
                </button>
                <button type="button" onClick={() => { if (confirm(`Delete "${task.title}"?`)) onDelete(task); }} className="flex items-center gap-3 min-h-[52px] px-4 text-base text-red-600">
                  <Trash2 size={18} />
                  <span className="flex-1 text-left">Delete task</span>
                </button>
              </div>
            )}

            <button type="submit" disabled={!draft.title.trim()} className="h-[54px] shrink-0 rounded-2xl bg-workspace-accent text-white text-[17px] font-bold active:scale-[0.98] transition-transform disabled:opacity-40">
              {task ? 'Save changes' : 'Add task'}
            </button>
          </form>
    </BottomSheet>
  );
};
