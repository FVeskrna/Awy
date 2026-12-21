import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Gift, Plus, Trash2, Pencil, ExternalLink, Check, X, UserPlus, Users } from 'lucide-react';
import { ModuleHeader } from '../../ModuleHeader';
import { useDevice } from '../../../hooks/useDevice';
import { useMobileLayout } from '../../../context/MobileLayoutContext';
import { useGifts } from './hooks/useGifts';
import { GiftIdea, GiftRecipient, GIFT_CURRENCIES } from './types';
import { parsePrice, formatPrice, normaliseLink, linkLabel, totalsByCurrency } from './giftUtils';
import { nextBirthday, whenLabel } from '../../../lib/birthdays';
import { format, parseISO } from 'date-fns';
import { Cake } from 'lucide-react';

const CURRENCY_KEY = 'awy_gift_currency';
const getDefaultCurrency = () => localStorage.getItem(CURRENCY_KEY) || 'USD';

// Shared by the table header and rows so the columns line up.
const ROW_COLS = 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_200px_72px]';

const inputClass =
  'w-full min-w-0 px-3 py-2 bg-workspace-sidebar border border-workspace-border rounded-xl text-base md:text-sm font-medium outline-none focus:border-workspace-accent focus:bg-white transition-all';

// ---------- Idea form (used for both adding and inline editing) ----------

interface IdeaFormProps {
  initial?: GiftIdea;
  submitLabel: string;
  onSubmit: (idea: Omit<GiftIdea, 'id' | 'createdAt'>) => void;
  onCancel?: () => void;
  descriptionRef?: React.Ref<HTMLInputElement>;
  autoFocus?: boolean;
  /** Pre-filled description for a new idea (e.g. text handed over from Capture). */
  defaultDescription?: string;
}

const IdeaForm: React.FC<IdeaFormProps> = ({ initial, submitLabel, onSubmit, onCancel, descriptionRef, autoFocus, defaultDescription }) => {
  const [description, setDescription] = useState(initial?.description ?? defaultDescription ?? '');
  const [link, setLink] = useState(initial?.link ?? '');
  const [price, setPrice] = useState(initial?.price != null ? String(initial.price) : '');
  const [currency, setCurrency] = useState(initial?.currency ?? getDefaultCurrency());
  const [linkError, setLinkError] = useState(false);
  const localDescRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    const normalisedLink = normaliseLink(link);
    if (link.trim() && !normalisedLink) {
      setLinkError(true);
      return;
    }
    localStorage.setItem(CURRENCY_KEY, currency);
    onSubmit({ description: description.trim(), link: normalisedLink, price: parsePrice(price), currency });
    if (!initial) {
      setDescription('');
      setLink('');
      setPrice('');
      setLinkError(false);
      localDescRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && onCancel) {
      e.stopPropagation();
      onCancel();
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
      className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_200px_auto] gap-2 md:gap-3 items-start"
    >
      <input
        ref={(el) => {
          (localDescRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
          if (typeof descriptionRef === 'function') descriptionRef(el);
          else if (descriptionRef) (descriptionRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
        }}
        autoFocus={autoFocus}
        value={description}
        onChange={e => setDescription(e.target.value)}
        placeholder="Gift idea, e.g. Wireless headphones"
        aria-label="Gift idea"
        maxLength={200}
        className={inputClass}
      />
      <div className="min-w-0">
        <input
          value={link}
          onChange={e => { setLink(e.target.value); setLinkError(false); }}
          placeholder="Link (optional)"
          aria-label="Link"
          inputMode="url"
          className={`${inputClass} ${linkError ? '!border-red-400' : ''}`}
        />
        {linkError && <p className="text-[10px] font-bold text-red-500 mt-1 px-1">That doesn't look like a web link</p>}
      </div>
      <div className="flex gap-2 min-w-0">
        <input
          value={price}
          onChange={e => setPrice(e.target.value)}
          placeholder="Price"
          aria-label="Price"
          inputMode="decimal"
          className={`${inputClass} text-right tabular-nums`}
        />
        <select
          value={currency}
          onChange={e => setCurrency(e.target.value)}
          aria-label="Currency"
          className="shrink-0 px-2 py-2 bg-workspace-sidebar border border-workspace-border rounded-xl text-base md:text-xs font-bold outline-none focus:border-workspace-accent cursor-pointer"
        >
          {GIFT_CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="flex gap-2 justify-end">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            title="Cancel"
            className="p-2.5 rounded-xl text-workspace-secondary hover:text-workspace-text hover:bg-workspace-sidebar transition-all"
          >
            <X size={16} />
          </button>
        )}
        <button
          type="submit"
          disabled={!description.trim()}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-workspace-accent text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-sm hover:brightness-110 active:scale-95 transition-all disabled:opacity-40 disabled:pointer-events-none flex-1 md:flex-none"
        >
          {initial ? <Check size={14} strokeWidth={3} /> : <Plus size={14} strokeWidth={3} />}
          {submitLabel}
        </button>
      </div>
    </form>
  );
};

// ---------- One idea row ----------

const IdeaRow: React.FC<{
  idea: GiftIdea;
  onSave: (patch: Omit<GiftIdea, 'id' | 'createdAt'>) => void;
  onDelete: () => void;
}> = ({ idea, onSave, onDelete }) => {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <div className="p-3 md:px-4 bg-workspace-selection/40 border-b border-workspace-border/30">
        <IdeaForm
          initial={idea}
          submitLabel="Save"
          autoFocus
          onSubmit={patch => { onSave(patch); setEditing(false); }}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }

  return (
    <div className={`group grid grid-cols-[minmax(0,1fr)_auto] ${ROW_COLS} gap-x-3 gap-y-1 items-center px-4 py-3 border-b border-workspace-border/30 hover:bg-workspace-sidebar/50 transition-colors`}>
      <button
        onClick={() => setEditing(true)}
        className="text-left text-sm font-semibold text-workspace-text break-words min-w-0"
        title="Edit"
      >
        {idea.description}
      </button>

      <div className="order-3 md:order-none col-span-1 min-w-0">
        {idea.link ? (
          <a
            href={idea.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 max-w-full text-xs font-medium text-workspace-accent hover:underline"
          >
            <ExternalLink size={12} className="shrink-0" />
            <span className="truncate">{linkLabel(idea.link)}</span>
          </a>
        ) : (
          <span className="hidden md:inline text-xs text-workspace-secondary/50">—</span>
        )}
      </div>

      <div className="order-2 md:order-none text-right text-sm font-bold tabular-nums text-workspace-text whitespace-nowrap">
        {idea.price !== null ? formatPrice(idea.price, idea.currency) : <span className="text-workspace-secondary/50 font-medium">—</span>}
      </div>

      <div className="order-4 md:order-none flex justify-end gap-1 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity">
        <button
          onClick={() => setEditing(true)}
          title="Edit idea"
          className="p-2 rounded-lg text-workspace-secondary hover:text-workspace-accent hover:bg-workspace-selection transition-all"
        >
          <Pencil size={14} />
        </button>
        <button
          onClick={() => { if (confirm(`Delete "${idea.description}"?`)) onDelete(); }}
          title="Delete idea"
          className="p-2 rounded-lg text-red-400 hover:bg-red-50 transition-all"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
};

// ---------- Add-person input ----------

const AddPersonForm: React.FC<{
  onAdd: (name: string) => void;
  inputRef?: React.Ref<HTMLInputElement>;
  large?: boolean;
}> = ({ onAdd, inputRef, large }) => {
  const [name, setName] = useState('');
  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd(name);
        setName('');
      }}
      className="flex gap-2"
    >
      <input
        ref={inputRef}
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder={large ? 'Who are you buying for?' : 'Add a person'}
        aria-label="Person's name"
        maxLength={60}
        className={`${inputClass} ${large ? 'py-3 md:text-base' : ''}`}
      />
      <button
        type="submit"
        disabled={!name.trim()}
        title="Add person"
        className="shrink-0 px-3 bg-workspace-text text-white rounded-xl hover:bg-workspace-accent transition-all disabled:opacity-30 disabled:pointer-events-none"
      >
        <Plus size={16} strokeWidth={3} />
      </button>
    </form>
  );
};

// ---------- Person header (name + rename + delete) ----------

/** Birthday line under a person's name: shows the next birthday, edits with a date field. */
const BirthdayRow: React.FC<{ birthday?: string | null; onChange: (birthday: string | null) => void }> = ({ birthday, onChange }) => {
  const [editing, setEditing] = useState(false);
  // The picker reports a full date while the year or month is still being changed, so keep a
  // draft and save only when the person is done: leaving the field, Enter, or Done.
  const [draft, setDraft] = useState(birthday ?? '');
  useEffect(() => { if (!editing) setDraft(birthday ?? ''); }, [birthday, editing]);
  const next = birthday ? nextBirthday(birthday) : null;
  const commit = () => {
    if (draft && draft !== birthday) onChange(draft);
    setEditing(false);
  };
  // Keeps the field focused when a button is pressed, so its click isn't lost to the blur.
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();
  if (editing || !birthday) {
    return (
      <div className="flex items-center gap-2 mt-2 flex-wrap">
        <Cake size={15} className="text-workspace-secondary shrink-0" aria-hidden="true" />
        <label className="sr-only" htmlFor="birthday-input">Birthday</label>
        <input
          id="birthday-input"
          type="date"
          value={draft}
          autoFocus={editing}
          onFocus={() => setEditing(true)}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }}
          className="h-9 px-2 rounded-lg border border-workspace-border bg-white text-sm font-medium outline-none focus:border-workspace-accent"
        />
        {!birthday && !editing && <span className="text-sm text-workspace-secondary">Add a birthday for reminders and the calendar</span>}
        {editing && (
          <>
            {birthday && <button onMouseDown={keepFocus} onClick={() => { onChange(null); setEditing(false); }} className="h-9 px-2 text-sm font-semibold text-red-600">Remove</button>}
            <button onMouseDown={keepFocus} onClick={commit} className="h-9 px-2 text-sm font-semibold text-workspace-accent">Done</button>
          </>
        )}
      </div>
    );
  }
  return (
    <button onClick={() => setEditing(true)} title="Change birthday" className="mt-2 inline-flex items-center gap-1.5 text-sm text-workspace-text">
      <Cake size={15} className="text-workspace-accent" aria-hidden="true" />
      <span className="font-semibold">{format(parseISO(birthday), 'd MMMM')}</span>
      {next && (
        <span className={next.daysUntil <= 14 ? 'text-workspace-accent font-semibold' : 'text-workspace-secondary'}>
          · {whenLabel(next.daysUntil)}{next.turning ? ` (turns ${next.turning})` : ''}
        </span>
      )}
      <Pencil size={13} className="text-workspace-secondary" aria-hidden="true" />
    </button>
  );
};

const PersonHeader: React.FC<{
  recipient: GiftRecipient;
  onRename: (name: string) => void;
  onBirthday: (birthday: string | null) => void;
  onDelete: () => void;
}> = ({ recipient, onRename, onBirthday, onDelete }) => {
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(recipient.name);
  const totals = totalsByCurrency(recipient.ideas);

  useEffect(() => {
    setRenaming(false);
    setDraft(recipient.name);
  }, [recipient.id, recipient.name]);

  const commit = () => {
    if (draft.trim() && draft.trim() !== recipient.name) onRename(draft);
    setRenaming(false);
  };

  return (
    <div className="flex items-start justify-between gap-4 mb-5">
      <div className="min-w-0">
        {renaming ? (
          <input
            autoFocus
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={e => {
              if (e.key === 'Enter') commit();
              if (e.key === 'Escape') { e.stopPropagation(); setDraft(recipient.name); setRenaming(false); }
            }}
            maxLength={60}
            aria-label="Rename person"
            className="text-2xl font-black tracking-tight bg-transparent border-b-2 border-workspace-accent outline-none w-full"
          />
        ) : (
          <button onClick={() => setRenaming(true)} title="Rename" className="group/name flex items-center gap-2 min-w-0 text-left">
            <h2 className="text-2xl font-black tracking-tight text-workspace-text truncate">{recipient.name}</h2>
            <Pencil size={14} className="shrink-0 text-workspace-secondary opacity-0 group-hover/name:opacity-100 transition-opacity" />
          </button>
        )}
        <p className="text-[10px] font-bold text-workspace-secondary uppercase tracking-[0.2em] mt-1">
          {recipient.ideas.length} {recipient.ideas.length === 1 ? 'idea' : 'ideas'}
          {totals.length > 0 && <> · Total {totals.join(' + ')}</>}
        </p>
        <BirthdayRow key={recipient.id} birthday={recipient.birthday} onChange={onBirthday} />
      </div>
      <button
        onClick={() => {
          const n = recipient.ideas.length;
          const msg = n > 0
            ? `Delete ${recipient.name} and their ${n} ${n === 1 ? 'idea' : 'ideas'}?`
            : `Delete ${recipient.name}?`;
          if (confirm(msg)) onDelete();
        }}
        title="Delete person"
        className="shrink-0 p-2.5 rounded-xl text-workspace-secondary hover:text-red-500 hover:bg-red-50 transition-all"
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
};

// ---------- Main app ----------

export const GiftsApp: React.FC = () => {
  const { isMobile } = useDevice();
  const { setFab, clearFab } = useMobileLayout();
  const {
    recipients, addRecipient, renameRecipient, setBirthday, deleteRecipient, addIdea, updateIdea, deleteIdea,
  } = useGifts();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isAddingPerson, setIsAddingPerson] = useState(false);
  // Text handed over from Capture (#gifts?action=create&text=...). The nonce remounts the add form.
  const [prefill, setPrefill] = useState<{ text: string; nonce: number } | null>(null);
  const ideaInputRef = useRef<HTMLInputElement | null>(null);
  const personInputRef = useRef<HTMLInputElement | null>(null);

  // Phone: the header's "+" opens the add-person field; focus it straight away.
  useEffect(() => {
    if (isAddingPerson) personInputRef.current?.focus();
  }, [isAddingPerson]);

  const selected = useMemo(
    () => recipients.find(r => r.id === selectedId) ?? recipients[0] ?? null,
    [recipients, selectedId]
  );
  const totalIdeas = recipients.reduce((n, r) => n + r.ideas.length, 0);

  // Latest values for the hash handler, which is only bound once.
  const stateRef = useRef({ selected });
  stateRef.current = { selected };

  const focusAddIdea = () => {
    const target = stateRef.current.selected ? ideaInputRef.current : personInputRef.current;
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    target?.focus();
  };

  // #gifts?action=create focuses the add form; #gifts?person=<id> opens a person.
  useEffect(() => {
    const handleHash = () => {
      const [view, query] = window.location.hash.replace('#', '').split('?');
      if (view !== 'gifts' || !query) return;
      const params = new URLSearchParams(query);
      const person = params.get('person');
      if (person) setSelectedId(person);
      const text = params.get('text');
      if (text) setPrefill({ text, nonce: Date.now() });
      if (params.get('action') === 'create') setTimeout(focusAddIdea, 50);
      history.replaceState(null, '', '#gifts');
    };
    window.addEventListener('hashchange', handleHash);
    handleHash();
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  useEffect(() => {
    setFab(Plus, focusAddIdea);
    return () => clearFab();
  }, [setFab, clearFab]);

  // After adding a person, jump straight to their idea field. A layout effect runs
  // before the browser handles the next keystroke, so fast typing isn't lost.
  const focusIdeaAfterRender = useRef(false);
  useLayoutEffect(() => {
    if (focusIdeaAfterRender.current && ideaInputRef.current) {
      focusIdeaAfterRender.current = false;
      ideaInputRef.current.focus();
    }
  });

  const handleAddPerson = (name: string) => {
    const r = addRecipient(name);
    setSelectedId(r.id);
    focusIdeaAfterRender.current = true;
  };

  // ---- Empty state: nobody added yet ----
  if (recipients.length === 0) {
    return (
      <div className="flex flex-col h-full bg-workspace-canvas overflow-hidden">
        <ModuleHeader title="Gift Ideas" subtitle="Ideas for the people you buy for" icon={Gift} />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-sm text-center">
            <div className="w-14 h-14 mx-auto mb-5 bg-workspace-selection rounded-2xl flex items-center justify-center text-workspace-accent border border-workspace-border/40">
              <Gift size={26} />
            </div>
            <h2 className="text-lg font-black tracking-tight text-workspace-text">Start with a person</h2>
            <p className="text-sm text-workspace-secondary mt-1 mb-6">
              Add someone you buy gifts for, then collect ideas for them as they come up.
            </p>
            <AddPersonForm onAdd={handleAddPerson} inputRef={personInputRef} large />
          </div>
        </div>
      </div>
    );
  }

  const ideasPanel = selected && (
    <div className="max-w-5xl">
      <PersonHeader
        recipient={selected}
        onRename={name => renameRecipient(selected.id, name)}
        onBirthday={b => setBirthday(selected.id, b)}
        onDelete={() => { deleteRecipient(selected.id); setSelectedId(null); }}
      />

      <div className="bg-white border border-workspace-border/50 rounded-2xl overflow-hidden">
        {!isMobile && selected.ideas.length > 0 && (
          <div className={`grid ${ROW_COLS} gap-3 px-4 py-2.5 bg-workspace-sidebar/60 border-b border-workspace-border/40 text-[9px] font-black uppercase tracking-[0.2em] text-workspace-secondary`}>
            <span>Idea</span>
            <span>Link</span>
            <span className="text-right">Price</span>
            <span />
          </div>
        )}

        {selected.ideas.map(idea => (
          <IdeaRow
            key={idea.id}
            idea={idea}
            onSave={patch => updateIdea(selected.id, idea.id, patch)}
            onDelete={() => deleteIdea(selected.id, idea.id)}
          />
        ))}

        {selected.ideas.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-workspace-secondary">
            No ideas for {selected.name} yet. Add the first one below.
          </div>
        )}

        <div className="p-3 md:px-4 bg-workspace-sidebar/30">
          <IdeaForm
            key={`${selected.id}-${prefill?.nonce ?? 0}`}
            submitLabel="Add"
            descriptionRef={ideaInputRef}
            defaultDescription={prefill?.text}
            onSubmit={idea => { addIdea(selected.id, idea); setPrefill(null); }}
          />
        </div>
      </div>
    </div>
  );

  // ---- Mobile: people as pinned header controls, ideas scroll below ----
  if (isMobile) {
    const chip = (active: boolean) =>
      `shrink-0 h-10 px-4 rounded-full text-[15px] font-semibold transition-transform active:scale-95 ${
        active ? 'bg-workspace-text text-white' : 'bg-white border border-workspace-border text-workspace-text'
      }`;
    return (
      <div className="flex flex-col h-full bg-workspace-canvas">
        <ModuleHeader title="Gift Ideas" subtitle="" icon={Gift}>
          <div role="tablist" aria-label="People" className="contents">
            {recipients.map(r => (
              <button key={r.id} role="tab" aria-selected={selected?.id === r.id} onClick={() => setSelectedId(r.id)} className={chip(selected?.id === r.id)}>
                {r.name}
                <span className={`ml-1.5 font-medium ${selected?.id === r.id ? 'text-white/70' : 'text-[#5C6169]'}`}>{r.ideas.length}</span>
              </button>
            ))}
          </div>
          <button
            onClick={() => setIsAddingPerson(true)}
            aria-label="Add a person"
            className="shrink-0 w-10 h-10 rounded-full border border-dashed border-workspace-border text-[#5C6169] flex items-center justify-center"
          >
            <Plus size={18} />
          </button>
        </ModuleHeader>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 pb-6">
          {isAddingPerson && (
            <div className="mb-4 flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <AddPersonForm onAdd={name => { handleAddPerson(name); setIsAddingPerson(false); }} inputRef={personInputRef} />
              </div>
              <button onClick={() => setIsAddingPerson(false)} className="h-11 px-1 text-base font-semibold text-workspace-accent shrink-0">Cancel</button>
            </div>
          )}
          {ideasPanel}
        </div>
      </div>
    );
  }

  // ---- Desktop: people sidebar + table ----
  return (
    <div className="flex flex-col h-full bg-workspace-canvas overflow-hidden">
      <ModuleHeader
        title="Gift Ideas"
        subtitle={`${recipients.length} ${recipients.length === 1 ? 'person' : 'people'} · ${totalIdeas} ${totalIdeas === 1 ? 'idea' : 'ideas'}`}
        icon={Gift}
        actionButton={
          <button
            onClick={() => personInputRef.current?.focus()}
            className="flex items-center gap-2 bg-workspace-accent text-white px-6 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-workspace-accent/20 hover:brightness-110 active:scale-95 transition-all"
          >
            <UserPlus size={16} strokeWidth={2.5} />
            <span>ADD PERSON</span>
          </button>
        }
      />

      <div className="flex-1 flex min-h-0">
        <aside className="w-64 shrink-0 border-r border-workspace-border/40 flex flex-col bg-workspace-canvas">
          <div className="px-4 pt-4 pb-2 flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-workspace-secondary">
            <Users size={12} /> People
          </div>
          <nav className="flex-1 overflow-y-auto no-scrollbar px-2 space-y-0.5">
            {recipients.map(r => {
              const active = selected?.id === r.id;
              const totals = totalsByCurrency(r.ideas);
              return (
                <button
                  key={r.id}
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-all ${
                    active ? 'bg-workspace-selection' : 'hover:bg-workspace-sidebar'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-bold truncate ${active ? 'text-workspace-accent' : 'text-workspace-text'}`}>{r.name}</span>
                    <span className="shrink-0 text-[10px] font-bold text-workspace-secondary tabular-nums">{r.ideas.length}</span>
                  </div>
                  {totals.length > 0 && (
                    <div className="text-[10px] font-medium text-workspace-secondary truncate tabular-nums mt-0.5">{totals.join(' + ')}</div>
                  )}
                  {(() => {
                    const nb = r.birthday ? nextBirthday(r.birthday) : null;
                    return nb && nb.daysUntil <= 30 ? (
                      <div className="text-[11px] font-semibold text-workspace-accent mt-0.5 flex items-center gap-1"><Cake size={11} aria-hidden="true" /> Birthday {whenLabel(nb.daysUntil)}</div>
                    ) : null;
                  })()}
                </button>
              );
            })}
          </nav>
          <div className="p-3 border-t border-workspace-border/30">
            <AddPersonForm onAdd={handleAddPerson} inputRef={personInputRef} />
          </div>
        </aside>

        <main className="flex-1 min-w-0 overflow-y-auto p-8 bg-workspace-sidebar/10">
          {ideasPanel}
        </main>
      </div>
    </div>
  );
};
