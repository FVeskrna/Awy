import React, { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../ui/BottomSheet';
import { ArrowUpRight } from 'lucide-react';
import { format, addDays } from 'date-fns';
import { taskService } from '../../services/taskService';
import { noteService } from '../../services/noteService';
import { fridgeService } from '../../services/fridgeService';
import { useAuth } from '../../services/authContext';
import { useSpace } from '../../context/SpaceContext';
import { FolderType, Task, TaskPriority } from '../../types';

export type CaptureType = 'task' | 'note' | 'snippet' | 'gift' | 'worklog' | 'receipt';

/** Which capture type a module's screen should preselect. */
export const captureTypeForView = (view: string): CaptureType => {
  switch (view) {
    case 'notes': return 'note';
    case 'fridge': return 'snippet';
    case 'gifts': return 'gift';
    case 'worklog': return 'worklog';
    case 'asset': return 'receipt';
    default: return 'task';
  }
};

/** The module a capture type saves into, so the shell can refresh it. */
export const viewForCaptureType: Record<CaptureType, string> = {
  task: 'tasks', note: 'notes', snippet: 'fridge', gift: 'gifts', worklog: 'worklog', receipt: 'asset',
};

const TYPES: { id: CaptureType; label: string }[] = [
  { id: 'task', label: 'Task' },
  { id: 'note', label: 'Note' },
  { id: 'snippet', label: 'Snippet' },
  { id: 'gift', label: 'Gift idea' },
  { id: 'worklog', label: 'Work log' },
  { id: 'receipt', label: 'Scan receipt' },
];

// Gift ideas, work logs and receipts need choices that live in their module (which person,
// which time block, the camera), so Capture hands over to it instead of saving here.
const HANDOFF: Partial<Record<CaptureType, { label: string; hash: (text: string) => string; hint: string }>> = {
  gift: { label: 'Continue in Gift Ideas', hash: t => `#gifts?action=create${t ? `&text=${encodeURIComponent(t)}` : ''}`, hint: 'You’ll pick who it’s for there.' },
  worklog: { label: 'Open Worklog', hash: () => '#worklog?action=log', hint: 'Worklog works out the time block from your day.' },
  receipt: { label: 'Open camera', hash: () => '#asset?action=scan', hint: 'Scans the receipt and reads it for you.' },
};

const PRIORITIES: { id: TaskPriority; label: string }[] = [
  { id: 'low', label: 'Normal' },
  { id: 'medium', label: 'High' },
  { id: 'high', label: 'Urgent' },
];

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto
  ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  : Math.random().toString(36).slice(2, 14));

/** First line becomes the title, the rest the body. */
const splitText = (text: string) => {
  const [first, ...rest] = text.trim().split('\n');
  return { title: first.trim(), body: rest.join('\n').trim() };
};

interface CaptureSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialType: CaptureType;
  onSaved: (type: CaptureType, message: string) => void;
}

export const CaptureSheet: React.FC<CaptureSheetProps> = ({ open, onOpenChange, initialType, onSaved }) => {
  const { user } = useAuth();
  const { isModuleVisible, isVisible: inSpace } = useSpace();
  const [type, setType] = useState<CaptureType>(initialType);
  const [text, setText] = useState('');
  const [due, setDue] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('low');
  const [folders, setFolders] = useState<FolderType[]>([]);
  const [folder, setFolder] = useState('');
  const [saving, setSaving] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  // Reset on every open, preselecting the type for the screen it was opened from.
  useEffect(() => {
    if (!open) return;
    setType(initialType);
    setText('');
    setDue('');
    setPriority('low');
    setSaving(false);
  }, [open, initialType]);

  useEffect(() => {
    if (!open || type !== 'note' || folders.length > 0) return;
    noteService.getFolders().then(f => {
      setFolders(f);
      if (!folder) setFolder(f.find(x => inSpace('noteFolders', x.id))?.id || f[0]?.id || 'Personal');
    }).catch(() => {});
  }, [open, type, folders.length, folder]);

  const handoff = HANDOFF[type];
  const { title, body } = splitText(text);
  const canSave = !!handoff || title.length > 0;
  const today = format(new Date(), 'yyyy-MM-dd');
  const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd');

  const save = async () => {
    if (!canSave || saving) return;
    if (handoff) {
      onOpenChange(false);
      // Let the sheet close before the module opens its own form.
      setTimeout(() => { window.location.hash = handoff.hash(text.trim()); }, 180);
      return;
    }
    setSaving(true);
    try {
      if (type === 'task') {
        const task: Task = {
          id: `TASK-${newId()}`,
          title,
          priority,
          dueDate: due,
          status: 'todo',
          completed: false,
          estimate: '30m',
          isFocused: false,
          createdAt: Date.now(),
        };
        await taskService.saveAll([task]);
        onSaved('task', 'Task added');
      } else if (type === 'note') {
        if (!user?.uid) throw new Error('Not signed in');
        await noteService.saveNote({
          id: newId(),
          title,
          content: body,
          category: folder || 'Personal',
          isPinned: false,
          createdAt: new Date().toISOString(),
        }, user.uid);
        onSaved('note', 'Note saved');
      } else if (type === 'snippet') {
        const snippet = fridgeService.createSnippet(title, body || title, 'plaintext', 'General');
        const ok = await fridgeService.saveOne(snippet);
        if (!ok) throw new Error('Snippet not saved');
        onSaved('snippet', 'Snippet saved');
      }
      if (navigator.vibrate) navigator.vibrate(10);
      onOpenChange(false);
    } catch (err) {
      console.error('Capture failed:', err);
      setSaving(false);
      alert('That didn’t save. Check your connection and try again.');
    }
  };

  const chip = (active: boolean) =>
    `h-10 px-4 rounded-full text-[15px] font-semibold transition-transform active:scale-95 ${
      active ? 'bg-workspace-text text-white' : 'bg-white border border-workspace-border text-workspace-text'
    }`;

  const saveLabel = handoff ? handoff.label
    : type === 'task' ? 'Add task' : type === 'note' ? 'Save note' : 'Save snippet';

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} label="Capture" initialFocusRef={textRef}>
          <div className="flex items-center justify-between px-5 pt-1 shrink-0">
            <h2 className="text-[22px] font-bold text-workspace-text">Capture</h2>
            <button onClick={() => onOpenChange(false)} className="h-11 px-1 text-base font-semibold text-workspace-accent">Cancel</button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-3 flex flex-col gap-5" style={{ paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}>
            <label className="block">
              <span className="sr-only">What do you want to capture?</span>
              <textarea
                ref={textRef}
                value={text}
                onChange={e => setText(e.target.value)}
                rows={3}
                placeholder={type === 'note' || type === 'snippet' ? 'Title on the first line, then the rest…' : 'What’s on your mind?'}
                enterKeyHint="done"
                className="w-full px-4 py-3 rounded-2xl border-2 border-workspace-border focus:border-workspace-accent outline-none text-lg leading-snug resize-none"
              />
            </label>

            <div className="flex flex-col gap-2.5">
              <span className="text-sm font-semibold text-[#5C6169]">Save as</span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Type">
                {TYPES.filter(t => t.id === type || isModuleVisible(viewForCaptureType[t.id])).map(t => (
                  <button key={t.id} role="radio" aria-checked={type === t.id} onClick={() => setType(t.id)} className={chip(type === t.id)}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {type === 'task' && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2.5">
                  <span className="text-sm font-semibold text-[#5C6169]">Due</span>
                  <div className="flex flex-wrap gap-2 items-center">
                    <button onClick={() => setDue('')} className={chip(due === '')}>No date</button>
                    <button onClick={() => setDue(today)} className={chip(due === today)}>Today</button>
                    <button onClick={() => setDue(tomorrow)} className={chip(due === tomorrow)}>Tomorrow</button>
                    <label className={`${chip(!!due && due !== today && due !== tomorrow)} relative flex items-center`}>
                      {due && due !== today && due !== tomorrow ? format(new Date(due), 'd MMM') : 'Pick date'}
                      <input
                        type="date"
                        value={due}
                        onChange={e => setDue(e.target.value)}
                        aria-label="Pick a due date"
                        className="absolute inset-0 opacity-0"
                      />
                    </label>
                  </div>
                </div>
                <div className="flex flex-col gap-2.5">
                  <span className="text-sm font-semibold text-[#5C6169]">Priority</span>
                  <div className="grid grid-cols-3 p-1 rounded-xl bg-[#F1F2F4]" role="radiogroup" aria-label="Priority">
                    {PRIORITIES.map(p => (
                      <button
                        key={p.id}
                        role="radio"
                        aria-checked={priority === p.id}
                        onClick={() => setPriority(p.id)}
                        className={`h-10 rounded-lg text-[15px] font-semibold ${priority === p.id ? 'bg-white shadow-sm text-workspace-text' : 'text-[#3B4049]'}`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {type === 'note' && folders.length > 0 && (
              <label className="flex items-center justify-between gap-3 min-h-[52px] px-4 rounded-2xl border border-workspace-border">
                <span className="text-base text-workspace-text">Folder</span>
                <select value={folder} onChange={e => setFolder(e.target.value)} className="bg-transparent text-base font-semibold text-workspace-accent outline-none text-right">
                  {folders.filter(f => f.id === folder || inSpace('noteFolders', f.id)).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </label>
            )}

            {handoff && <p className="text-sm text-[#5C6169] -mt-1">{handoff.hint}</p>}

            <button
              onClick={save}
              disabled={!canSave || saving}
              className="h-[54px] shrink-0 rounded-2xl bg-workspace-accent text-white text-[17px] font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-40"
            >
              {saving ? 'Saving…' : saveLabel}
              {handoff && <ArrowUpRight size={18} strokeWidth={2.5} />}
            </button>
          </div>
    </BottomSheet>
  );
};
