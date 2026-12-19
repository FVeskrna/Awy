import React, { useMemo, useState } from 'react';
import { ChevronRight, Search, X, Plus } from 'lucide-react';
import { getAllModules } from '../../services/moduleRegistry';
import { toolRegistry } from '../../config/toolRegistry';
import { useSearchIndex } from '../../services/searchService';
import { KIND_LABEL, SearchHit, SearchKind, groupHits, parseQuery, searchDocs } from '../../lib/search';
import { HitDetail, Highlight, KIND_ICON, openHit } from '../search/searchUi';

interface Entry {
  id: string;
  title: string;
  subtitle: string;
  hash: string;
  icon: React.ElementType;
}

const score = (entry: Entry, q: string) => {
  const t = entry.title.toLowerCase();
  if (t.startsWith(q)) return 0;
  if (t.split(/\s+/).some(w => w.startsWith(q))) return 1;
  if (t.includes(q)) return 2;
  if (entry.subtitle.toLowerCase().includes(q)) return 3;
  return -1;
};

const filterEntries = (entries: Entry[], q: string) =>
  entries
    .map(e => ({ e, s: score(e, q) }))
    .filter(x => x.s >= 0)
    .sort((a, b) => a.s - b.s)
    .map(x => x.e);

const Row: React.FC<{ entry: Entry; tone?: 'action' }> = ({ entry, tone }) => {
  const Icon = entry.icon;
  return (
    <a href={entry.hash} className="flex items-center gap-3 min-h-[60px] px-4 active:bg-[#F1F2F4]">
      <span className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${
        tone === 'action' ? 'bg-workspace-accent text-white' : 'bg-workspace-selection text-workspace-accent'
      }`}>
        <Icon size={18} strokeWidth={2.2} />
      </span>
      <span className="flex-1 min-w-0 py-2">
        <span className="block text-base font-semibold text-workspace-text truncate">{entry.title}</span>
        <span className="block text-sm text-[#5C6169] truncate">{entry.subtitle}</span>
      </span>
      <ChevronRight size={18} className="text-[#8A8F96] shrink-0" />
    </a>
  );
};

const Group: React.FC<{ title: string; entries: Entry[]; tone?: 'action' }> = ({ title, entries, tone }) =>
  entries.length === 0 ? null : (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-[15px] font-semibold text-[#5C6169]">{title}</h2>
      <div className="bg-white rounded-2xl overflow-hidden divide-y divide-[#ECEEF1]">
        {entries.map(e => <Row key={e.id} entry={e} tone={tone} />)}
      </div>
    </section>
  );

const CONTENT_PREVIEW = 5;
const MARK = 'bg-[#FFE58A] text-workspace-text rounded-sm px-px';

/** One type of content results (tasks, notes, …), five at a time with "Show all". */
const HitGroup: React.FC<{ kind: SearchKind; hits: SearchHit[] }> = ({ kind, hits }) => {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? hits : hits.slice(0, CONTENT_PREVIEW);
  const Icon = KIND_ICON[kind];
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-[15px] font-semibold text-[#5C6169]">{KIND_LABEL[kind]}</h2>
      <div className="bg-white rounded-2xl overflow-hidden divide-y divide-[#ECEEF1]">
        {shown.map(hit => (
          <button key={hit.doc.id} onClick={() => openHit(hit)} className="w-full text-left flex items-center gap-3 min-h-[60px] px-4 active:bg-[#F1F2F4]">
            <span className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 bg-workspace-selection text-workspace-accent">
              <Icon size={18} strokeWidth={2.2} />
            </span>
            <span className="flex-1 min-w-0 py-2">
              <span className={`block text-base font-semibold truncate ${hit.doc.done ? 'line-through text-[#8A8F96]' : 'text-workspace-text'}`}>
                <Highlight text={hit.doc.title} ranges={hit.titleRanges} markClassName={MARK} />
              </span>
              {(hit.excerpt || hit.doc.subtitle) && (
                <span className="block text-sm text-[#5C6169] truncate"><HitDetail hit={hit} markClassName={MARK} /></span>
              )}
            </span>
            <ChevronRight size={18} className="text-[#8A8F96] shrink-0" />
          </button>
        ))}
        {hits.length > CONTENT_PREVIEW && (
          <button onClick={() => setExpanded(e => !e)} className="w-full min-h-[48px] px-4 text-left text-[15px] font-semibold text-workspace-accent">
            {expanded ? 'Show fewer' : `Show all ${hits.length}`}
          </button>
        )}
      </div>
    </section>
  );
};

export const AllAppsScreen: React.FC = () => {
  const [query, setQuery] = useState('');
  const { docs, loading } = useSearchIndex(true);

  const { apps, tools, actions } = useMemo(() => {
    const modules = getAllModules();
    return {
      apps: modules.map<Entry>(m => ({ id: `app-${m.id}`, title: m.name, subtitle: m.description, hash: `#${m.id}`, icon: m.icon })),
      tools: toolRegistry.map<Entry>(t => ({ id: `tool-${t.id}`, title: t.name, subtitle: t.description, hash: `#toolbox?tool=${t.id}`, icon: t.icon })),
      actions: [
        ...modules
          .filter(m => m.quickAction)
          .map<Entry>(m => ({ id: `act-${m.id}`, title: m.quickAction!.label, subtitle: m.name, hash: m.quickAction!.hash, icon: m.quickAction!.icon ?? Plus })),
        { id: 'act-scan', title: 'Scan receipt', subtitle: 'Smart Asset', hash: '#asset?action=scan', icon: Plus },
      ],
    };
  }, []);

  const trimmed = query.trim();
  const { kinds } = parseQuery(trimmed);
  const q = trimmed.toLowerCase();
  // A type filter ("t: budget") searches content only.
  const results = q
    ? kinds
      ? { actions: [], apps: [], tools: [] }
      : { actions: filterEntries(actions, q), apps: filterEntries(apps, q), tools: filterEntries(tools, q) }
    : null;
  const hitGroups = useMemo(() => (trimmed ? groupHits(searchDocs(docs, trimmed, 200)) : []), [docs, trimmed]);
  const nothing = results && results.actions.length + results.apps.length + results.tools.length === 0 && hitGroups.length === 0;

  const openFirst = () => {
    if (!results) return;
    const first = results.actions[0] || results.apps[0];
    if (first) window.location.hash = first.hash;
    else if (hitGroups[0]) openHit(hitGroups[0].hits[0]);
    else if (results.tools[0]) window.location.hash = results.tools[0].hash;
  };

  return (
    <div className="min-h-full bg-[#F7F8FA] pt-safe pb-8">
      <div className="sticky top-0 z-10 bg-[#F7F8FA]/95 backdrop-blur px-4 pt-5 pb-3">
        <h1 className="px-1 text-[34px] leading-tight font-extrabold tracking-tight text-workspace-text mb-3">All apps</h1>
        <label className="flex items-center gap-2.5 h-12 px-4 rounded-2xl bg-white border border-workspace-border focus-within:border-workspace-accent">
          <Search size={20} className="text-[#5C6169] shrink-0" />
          <span className="sr-only">Search everything</span>
          <input
            type="text"
            inputMode="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search everything"
            enterKeyHint="search"
            autoCapitalize="none"
            autoCorrect="off"
            className="flex-1 min-w-0 bg-transparent outline-none text-base"
            onKeyDown={e => { if (e.key === 'Enter') openFirst(); }}
          />
          {query && (
            <button onClick={() => setQuery('')} aria-label="Clear search" className="w-8 h-8 -mr-2 flex items-center justify-center text-[#8A8F96]">
              <X size={18} />
            </button>
          )}
        </label>
        {!query && (
          <p className="px-1 mt-2 text-[13px] text-[#5C6169]">Tasks, notes, snippets, gift ideas, receipts, work log and more. Tip: <span className="font-mono">t:</span> for tasks only.</p>
        )}
      </div>

      <div className="px-4 flex flex-col gap-6 pt-2">
        {results ? (
          <>
            <Group title="Actions" entries={results.actions} tone="action" />
            <Group title="Apps" entries={results.apps} />
            {hitGroups.map(g => <HitGroup key={g.kind} kind={g.kind} hits={g.hits} />)}
            <Group title="Tools" entries={results.tools} />
            {loading && hitGroups.length === 0 && <p className="px-1 text-[15px] text-[#5C6169]">Searching your content…</p>}
            {nothing && !loading && <p className="px-1 text-[15px] text-[#5C6169]">Nothing matches “{trimmed}”.</p>}
          </>
        ) : (
          <>
            <Group title="Apps" entries={apps} />
            <Group title="Toolbox" entries={tools} />
          </>
        )}
      </div>
    </div>
  );
};
