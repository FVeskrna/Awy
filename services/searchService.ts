import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { taskService } from './taskService';
import { noteService } from './noteService';
import { fridgeService } from './fridgeService';
import { habitService } from './habitService';
import { assetService } from './assetService';
import { worklogService } from './worklogService';
import { SearchDoc, plainText } from '../lib/search';
import { supabase } from '../lib/supabase';
import { readUserData } from '../lib/userStorage';
import type { GiftRecipient } from '../components/modules/gifts/types';
import type { Whiteboard } from '../components/modules/whiteboard/types';

/**
 * Builds the search index from every module. Each source loads in parallel; one that fails
 * (offline with no copy, missing table) is skipped instead of breaking search. Services fall back
 * to this device's offline copies, and Gift Ideas / Whiteboard are read from their local stores.
 */

const PRIORITY_LABEL: Record<string, string> = { high: 'Urgent', medium: 'High' };

const shortDate = (iso?: string) => {
  if (!iso) return '';
  try { return format(parseISO(iso), 'd MMM yyyy'); } catch { return ''; }
};

/** This account's local copy of a module that stores its data locally first (Gift Ideas, Whiteboard). */
const readLocal = async <T,>(key: string): Promise<T | null> => {
  const { data: { session } } = await supabase.auth.getSession();
  return readUserData<T>(key, session?.user?.id);
};

const enc = encodeURIComponent;

async function taskDocs(): Promise<SearchDoc[]> {
  const tasks = await taskService.getAll();
  return tasks.filter(t => !t.parentId).map(t => {
    const done = t.status === 'done' || t.status === 'wont_do' || t.completed;
    return {
      id: `task:${t.id}`,
      kind: 'task' as const,
      title: t.title,
      subtitle: [done ? 'Done' : t.status === 'in_progress' ? 'In progress' : PRIORITY_LABEL[t.priority], t.category, t.dueDate ? `Due ${shortDate(t.dueDate)}` : ''].filter(Boolean).join(' · '),
      hash: `#tasks?id=${enc(t.id)}`,
      done,
      time: t.createdAt,
    };
  });
}

async function noteDocs(): Promise<SearchDoc[]> {
  const [notes, folders] = await Promise.all([noteService.getNotes(), noteService.getFolders()]);
  const folderName = (id: string) => folders.find(f => f.id === id)?.name ?? id;
  return notes.map(n => ({
    id: `note:${n.id}`,
    kind: 'note' as const,
    title: n.title || 'Untitled',
    subtitle: [folderName(n.category), shortDate(n.createdAt)].filter(Boolean).join(' · '),
    body: plainText(n.content || ''),
    hash: `#notes?id=${enc(n.id)}`,
    time: Date.parse(n.createdAt) || 0,
  }));
}

async function snippetDocs(): Promise<SearchDoc[]> {
  const snippets = await fridgeService.getAll();
  return snippets.map(s => ({
    id: `snippet:${s.id}`,
    kind: 'snippet' as const,
    title: s.title,
    subtitle: [s.tag, s.language].filter(Boolean).join(' · '),
    body: s.content,
    hash: `#fridge?id=${enc(s.id)}`,
    time: s.updatedAt,
  }));
}

async function giftDocs(): Promise<SearchDoc[]> {
  const recipients = (await readLocal<GiftRecipient[]>('awy_gift_ideas')) ?? [];
  const docs: SearchDoc[] = [];
  for (const r of recipients) {
    docs.push({
      id: `person:${r.id}`,
      kind: 'person',
      title: r.name,
      subtitle: `${r.ideas.length} ${r.ideas.length === 1 ? 'gift idea' : 'gift ideas'}`,
      body: r.ideas.map(i => i.description).join(' · '),
      hash: `#gifts?person=${enc(r.id)}`,
    });
    for (const i of r.ideas) {
      docs.push({
        id: `gift:${i.id}`,
        kind: 'gift',
        title: i.description,
        subtitle: [`For ${r.name}`, i.price !== null ? `${i.price} ${i.currency}` : ''].filter(Boolean).join(' · '),
        body: i.link,
        hash: `#gifts?person=${enc(r.id)}`,
        time: Date.parse(i.createdAt) || 0,
      });
    }
  }
  return docs;
}

async function boardDocs(): Promise<SearchDoc[]> {
  const boards = (await readLocal<Whiteboard[]>('awy_whiteboards')) ?? [];
  return boards.map(b => {
    const stickies = b.items.filter(i => i.type === 'sticky').map(i => (i as { content: string }).content).filter(Boolean);
    return {
      id: `board:${b.id}`,
      kind: 'board' as const,
      title: b.name,
      subtitle: `${b.items.length} ${b.items.length === 1 ? 'item' : 'items'}`,
      body: stickies.join(' · '),
      hash: `#whiteboard?id=${enc(b.id)}`,
      time: Date.parse(b.createdAt) || 0,
    };
  });
}

async function assetDocs(): Promise<SearchDoc[]> {
  const assets = await assetService.getAssets();
  return assets.map(a => ({
    id: `asset:${a.id}`,
    kind: 'asset' as const,
    title: a.productName,
    subtitle: [a.storeName, shortDate(a.purchaseDate), a.price ? `${a.price} ${a.currency}` : ''].filter(Boolean).join(' · '),
    hash: '#asset',
    time: Date.parse(a.purchaseDate) || 0,
  }));
}

async function habitDocs(): Promise<SearchDoc[]> {
  const data = await habitService.getData();
  return data.items.map(h => ({
    id: `habit:${h.id}`,
    kind: 'habit' as const,
    title: h.name,
    subtitle: h.streak > 0 ? `${h.streak}-day streak` : 'Habit',
    hash: '#checklist',
  }));
}

async function worklogDocs(): Promise<SearchDoc[]> {
  const logs = await worklogService.getRecentLogs();
  return logs.map(l => ({
    id: `worklog:${l.id}`,
    kind: 'worklog' as const,
    title: l.raw_content || l.work_item || 'Work',
    subtitle: [l.work_item, shortDate(l.date), worklogService.formatJiraTime(l.duration_minutes)].filter(Boolean).join(' · '),
    hash: `#worklog?date=${enc(l.date)}`,
    time: Date.parse(l.start_time) || 0,
  }));
}

const SOURCES = [taskDocs, noteDocs, snippetDocs, giftDocs, boardDocs, assetDocs, habitDocs, worklogDocs];

export async function loadSearchDocs(): Promise<SearchDoc[]> {
  const results = await Promise.allSettled(SOURCES.map(load => load()));
  return results.flatMap(r => {
    if (r.status === 'fulfilled') return r.value;
    console.warn('search: a source failed to load and was skipped.', r.reason);
    return [];
  });
}

// ---------- shared in-memory index ----------

let cache: SearchDoc[] | null = null;
let inflight: Promise<SearchDoc[]> | null = null;
let loadedAt = 0;
const STALE_MS = 30_000;

function refresh(): Promise<SearchDoc[]> {
  if (!inflight) {
    inflight = loadSearchDocs()
      .then(docs => { cache = docs; loadedAt = Date.now(); return docs; })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

/**
 * The search index for a search UI. `active` is whether the search is open: the index loads (or
 * refreshes, if older than 30s) when it becomes active, while the previous copy is shown at once.
 */
export function useSearchIndex(active: boolean): { docs: SearchDoc[]; loading: boolean } {
  const [docs, setDocs] = useState<SearchDoc[]>(cache ?? []);
  const [loading, setLoading] = useState(!cache);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    if (cache) setDocs(cache);
    if (!cache || Date.now() - loadedAt > STALE_MS) {
      setLoading(!cache);
      refresh().then(d => { if (!cancelled) { setDocs(d); setLoading(false); } });
    }
    return () => { cancelled = true; };
  }, [active]);

  return { docs, loading };
}

/** Drop the in-memory index (e.g. on sign-out). */
export function clearSearchIndex() {
  cache = null;
  loadedAt = 0;
}
