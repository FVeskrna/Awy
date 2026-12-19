import React from 'react';
import { ChevronLeft, Pin, Trash2, FileText, Plus, Check, Search } from 'lucide-react';
import { format, isThisYear, isToday, isYesterday } from 'date-fns';
import { Note, FolderType } from '../../../types';
import { MarkdownEditor } from '../../notes/MarkdownEditor';

/** Plain-text preview of a note's markdown/HTML body. */
const preview = (content: string) =>
  content
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`~\-\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const shortDate = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return 'Yesterday';
  return format(d, isThisYear(d) ? 'd MMM' : 'd MMM yyyy');
};

const chipClass = (active: boolean) =>
  `shrink-0 h-10 px-4 rounded-full text-[15px] font-semibold transition-transform active:scale-95 ${
    active ? 'bg-workspace-text text-white' : 'bg-white border border-workspace-border text-workspace-text'
  }`;

// ---------- header pieces (rendered in the pinned module header) ----------

export const NoteFoldersMobile: React.FC<{
  folders: FolderType[];
  activeFolderId: string;
  onFolder: (id: string) => void;
  onAddFolder: () => void;
}> = ({ folders, activeFolderId, onFolder, onAddFolder }) => (
  <div role="tablist" aria-label="Folders" className="contents">
    <button role="tab" aria-selected={activeFolderId === 'all'} onClick={() => onFolder('all')} className={chipClass(activeFolderId === 'all')}>All</button>
    {folders.map(f => (
      <button key={f.id} role="tab" aria-selected={activeFolderId === f.id} onClick={() => onFolder(f.id)} className={chipClass(activeFolderId === f.id)}>{f.name}</button>
    ))}
    <button onClick={onAddFolder} aria-label="New folder" className="shrink-0 w-10 h-10 rounded-full border border-dashed border-workspace-border text-[#5C6169] flex items-center justify-center">
      <Plus size={18} />
    </button>
  </div>
);

/** Replaces the header's title row while searching. */
export const NoteSearchRow: React.FC<{ query: string; onQuery: (q: string) => void; onCancel: () => void }> = ({ query, onQuery, onCancel }) => (
  <div className="flex items-center gap-2 pl-4 pr-2 min-h-[52px]">
    <label className="flex-1 min-w-0 flex items-center gap-2 h-10 px-3 rounded-xl bg-[#F1F2F4]">
      <Search size={18} className="text-[#5C6169] shrink-0" />
      <span className="sr-only">Search notes</span>
      <input
        autoFocus
        value={query}
        onChange={e => onQuery(e.target.value)}
        placeholder="Search notes"
        inputMode="search"
        enterKeyHint="search"
        className="flex-1 min-w-0 bg-transparent outline-none text-base"
      />
    </label>
    <button onClick={onCancel} className="h-11 px-2 text-base font-semibold text-workspace-accent shrink-0">Cancel</button>
  </div>
);

// ---------- list ----------

interface NoteListMobileProps {
  pinned: Note[];
  rest: Note[];
  folders: FolderType[];
  hasSearch: boolean;
  onOpen: (note: Note) => void;
}

const NoteRows: React.FC<{ notes: Note[]; folders: FolderType[]; onOpen: (n: Note) => void }> = ({ notes, folders, onOpen }) => (
  <div className="bg-white rounded-2xl overflow-hidden">
    {notes.map((note, i) => {
      const text = preview(note.content);
      const folderName = folders.find(f => f.id === note.category)?.name ?? note.category;
      return (
        <button
          key={note.id}
          onClick={() => onOpen(note)}
          className={`w-full text-left px-4 py-3 flex flex-col gap-0.5 active:bg-[#F1F2F4] ${i > 0 ? 'border-t border-[#ECEEF1]' : ''}`}
        >
          <span className="flex items-center gap-1.5 text-base font-semibold text-workspace-text">
            {note.isPinned && <Pin size={13} className="text-workspace-accent shrink-0" fill="currentColor" aria-label="Pinned" />}
            <span className="truncate">{note.title || 'Untitled'}</span>
          </span>
          {text && <span className="text-[15px] leading-snug text-[#4A4F57] line-clamp-2">{text}</span>}
          <span className="text-[13px] text-[#5C6169]">{[shortDate(note.createdAt), folderName].filter(Boolean).join(' · ')}</span>
        </button>
      );
    })}
  </div>
);

export const NoteListMobile: React.FC<NoteListMobileProps> = ({ pinned, rest, folders, hasSearch, onOpen }) => (
  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F7F8FA] pt-3 pb-6">

    <div className="px-4 flex flex-col gap-5">
      {pinned.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-[15px] font-semibold text-[#5C6169]">Pinned</h2>
          <NoteRows notes={pinned} folders={folders} onOpen={onOpen} />
        </section>
      )}
      {rest.length > 0 && (
        <section className="flex flex-col gap-2">
          {pinned.length > 0 && <h2 className="px-1 text-[15px] font-semibold text-[#5C6169]">Notes</h2>}
          <NoteRows notes={rest} folders={folders} onOpen={onOpen} />
        </section>
      )}
      {pinned.length === 0 && rest.length === 0 && (
        <div className="py-12 rounded-2xl bg-white flex flex-col items-center gap-3 text-center px-6">
          <FileText size={32} className="text-[#C4C8CE]" />
          <p className="text-[15px] text-[#5C6169]">{hasSearch ? 'No notes match your search.' : 'No notes here yet. Tap + to write one.'}</p>
        </div>
      )}
    </div>
  </div>
);

// ---------- full-screen editor ----------

interface NoteEditorMobileProps {
  isNew: boolean;
  title: string;
  content: string;
  category: string;
  folders: FolderType[];
  isPinned: boolean;
  syncStatus: 'synced' | 'syncing' | 'unsaved';
  onTitle: (v: string) => void;
  onContent: (v: string) => void;
  onCategory: (v: string) => void;
  onTogglePin?: () => void;
  onDelete?: () => void;
  onClose: () => void;
}

export const NoteEditorMobile: React.FC<NoteEditorMobileProps> = ({
  isNew, title, content, category, folders, isPinned, syncStatus,
  onTitle, onContent, onCategory, onTogglePin, onDelete, onClose,
}) => (
  <div role="dialog" aria-modal="true" aria-label={title || 'New note'} className="fixed inset-0 z-[80] h-dvh bg-white flex flex-col pt-safe">
    <div className="flex items-center justify-between gap-2 px-2 min-h-[52px] border-b border-[#ECEEF1] shrink-0">
      <button onClick={onClose} className="flex items-center gap-0.5 h-11 pl-1 pr-3 text-[17px] text-workspace-accent active:opacity-60">
        <ChevronLeft size={24} strokeWidth={2.25} />
        Notes
      </button>
      <span className="text-[13px] font-medium text-[#5C6169] flex items-center gap-1" aria-live="polite">
        {syncStatus === 'syncing' && 'Saving…'}
        {syncStatus === 'unsaved' && 'Editing'}
        {syncStatus === 'synced' && !isNew && <><Check size={14} /> Saved</>}
      </span>
      <div className="flex items-center">
        {onTogglePin && (
          <button onClick={onTogglePin} aria-label={isPinned ? 'Unpin note' : 'Pin note'} aria-pressed={isPinned} className="w-11 h-11 flex items-center justify-center text-workspace-accent">
            <Pin size={20} fill={isPinned ? 'currentColor' : 'none'} />
          </button>
        )}
        {onDelete && (
          <button onClick={onDelete} aria-label="Delete note" className="w-11 h-11 flex items-center justify-center text-red-600">
            <Trash2 size={20} />
          </button>
        )}
      </div>
    </div>

    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-4" style={{ paddingBottom: 'calc(32px + env(safe-area-inset-bottom, 0px))' }}>
      <label className="block">
        <span className="sr-only">Title</span>
        <input
          value={title}
          onChange={e => onTitle(e.target.value)}
          autoFocus={isNew}
          placeholder="Title"
          enterKeyHint="next"
          className="w-full text-[26px] leading-tight font-bold text-workspace-text outline-none placeholder:text-[#B5B9BF]"
        />
      </label>
      {folders.length > 0 && (
        <label className="mt-2 inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-[#F1F2F4] text-[15px] text-[#3B4049]">
          <span className="sr-only">Folder</span>
          <select value={category} onChange={e => onCategory(e.target.value)} className="bg-transparent outline-none font-semibold">
            {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
      )}
      <div className="mt-4">
        <MarkdownEditor content={content} onChange={onContent} placeholder="Start writing… (type / for commands)" className="min-h-[50dvh]" />
      </div>
    </div>
  </div>
);
