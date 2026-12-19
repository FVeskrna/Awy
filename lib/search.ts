/**
 * Search across everything in AWY. Pure functions: the loader (services/searchService) turns each
 * module's data into SearchDocs; this file matches, ranks and highlights them.
 *
 * - Accent- and case-insensitive ("tomas" finds "Tomáš").
 * - Every word of the query must match somewhere in the item (title, subtitle or body).
 * - Title matches rank above subtitle and body matches; word starts above mid-word matches.
 * - "t: budget" limits to one type (see KIND_PREFIXES).
 */

export type SearchKind = 'task' | 'note' | 'snippet' | 'gift' | 'person' | 'board' | 'asset' | 'habit' | 'worklog';

export interface SearchDoc {
  id: string;
  kind: SearchKind;
  title: string;
  subtitle?: string;
  /** Longer text searched too (note body, snippet content…); shown as an excerpt when it matches. */
  body?: string;
  /** Where the result opens, e.g. "#notes?id=abc". */
  hash: string;
  /** Finished/archived items rank a little lower. */
  done?: boolean;
  /** Epoch ms; newer items win ties. */
  time?: number;
}

export type Range = [start: number, end: number];

export interface SearchHit {
  doc: SearchDoc;
  score: number;
  titleRanges: Range[];
  /** Present when the body matched: a short excerpt with highlight ranges inside it. */
  excerpt?: { text: string; ranges: Range[] };
}

export const KIND_LABEL: Record<SearchKind, string> = {
  task: 'Tasks',
  note: 'Notes',
  snippet: 'Snippets',
  gift: 'Gift ideas',
  person: 'People',
  board: 'Whiteboards',
  asset: 'Receipts & assets',
  habit: 'Habits',
  worklog: 'Work log',
};

/** Type filters: "t: budget", "notes: lisbon", "g:teapot". */
export const KIND_PREFIXES: Record<string, SearchKind[]> = {
  t: ['task'], task: ['task'], tasks: ['task'],
  n: ['note'], note: ['note'], notes: ['note'],
  s: ['snippet'], snippet: ['snippet'], snippets: ['snippet'],
  g: ['gift', 'person'], gift: ['gift', 'person'], gifts: ['gift', 'person'],
  b: ['board'], board: ['board'], boards: ['board'], wb: ['board'],
  a: ['asset'], asset: ['asset'], assets: ['asset'], r: ['asset'], receipt: ['asset'], receipts: ['asset'],
  h: ['habit'], habit: ['habit'], habits: ['habit'],
  w: ['worklog'], log: ['worklog'], worklog: ['worklog'],
};

// ---------- normalisation with a map back to the original string ----------

const stripMarks = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function normalise(s: string): string {
  return stripMarks(s);
}

/** Normalised text plus, for each of its characters, the index of the original character. */
function normaliseWithMap(s: string): { text: string; map: number[] } {
  let text = '';
  const map: number[] = [];
  let i = 0;
  for (const ch of s) {
    const n = stripMarks(ch);
    for (let k = 0; k < n.length; k++) map.push(i);
    text += n;
    i += ch.length;
  }
  map.push(i); // end sentinel
  return { text, map };
}

/** Ranges in the original string where any of the (normalised) terms occur. */
export function findRanges(original: string, terms: string[]): Range[] {
  if (!original || terms.length === 0) return [];
  const { text, map } = normaliseWithMap(original);
  const ranges: Range[] = [];
  for (const term of terms) {
    if (!term) continue;
    let from = 0;
    for (;;) {
      const at = text.indexOf(term, from);
      if (at === -1) break;
      ranges.push([map[at], map[at + term.length]]);
      from = at + term.length;
    }
  }
  return mergeRanges(ranges);
}

function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

// ---------- query parsing ----------

export interface ParsedQuery {
  terms: string[];
  kinds: SearchKind[] | null;
}

export function parseQuery(query: string): ParsedQuery {
  let q = query.trim();
  let kinds: SearchKind[] | null = null;
  const prefix = q.match(/^([a-z]+):\s*/i);
  if (prefix && KIND_PREFIXES[prefix[1].toLowerCase()]) {
    kinds = KIND_PREFIXES[prefix[1].toLowerCase()];
    q = q.slice(prefix[0].length);
  }
  const terms = normalise(q).split(/\s+/).filter(Boolean);
  return { terms, kinds };
}

// ---------- matching and ranking ----------

const isWordStart = (text: string, at: number) => at === 0 || /[^a-z0-9]/.test(text[at - 1]);

function termScore(field: string, term: string, weight: number): number {
  let best = 0;
  let from = 0;
  for (;;) {
    const at = field.indexOf(term, from);
    if (at === -1) break;
    best = Math.max(best, isWordStart(field, at) ? weight * 2 : weight);
    if (best === weight * 2) break;
    from = at + 1;
  }
  return best;
}

// Short lead-in so the match stays visible on a phone's single truncated line.
const EXCERPT_BEFORE = 24;
const EXCERPT_AFTER = 100;

function makeExcerpt(body: string, terms: string[]): SearchHit['excerpt'] {
  const flat = body.replace(/\s+/g, ' ').trim();
  const ranges = findRanges(flat, terms);
  if (ranges.length === 0) return undefined;
  let start = Math.max(0, ranges[0][0] - EXCERPT_BEFORE);
  // Start at a word boundary rather than mid-word.
  if (start > 0) {
    const space = flat.indexOf(' ', start);
    if (space !== -1 && space < ranges[0][0]) start = space + 1;
  }
  const end = Math.min(flat.length, ranges[0][1] + EXCERPT_AFTER);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < flat.length ? '…' : '';
  const text = prefix + flat.slice(start, end) + suffix;
  const shift = prefix.length - start;
  return {
    text,
    ranges: ranges
      .filter(([a, b]) => a >= start && b <= end)
      .map(([a, b]) => [a + shift, b + shift] as Range),
  };
}

export function searchDocs(docs: SearchDoc[], query: string, limit = 60): SearchHit[] {
  const { terms, kinds } = parseQuery(query);
  if (terms.length === 0 && !kinds) return [];

  const phrase = terms.join(' ');
  const hits: SearchHit[] = [];

  for (const doc of docs) {
    if (kinds && !kinds.includes(doc.kind)) continue;
    const title = normalise(doc.title);
    const subtitle = doc.subtitle ? normalise(doc.subtitle) : '';
    const body = doc.body ? normalise(doc.body) : '';

    let score = 0;
    let bodyOnly = false;
    let matchedAll = true;
    for (const term of terms) {
      const t = termScore(title, term, 15);
      const s = termScore(subtitle, term, 5);
      const b = termScore(body, term, 2);
      const best = Math.max(t, s, b);
      if (best === 0) { matchedAll = false; break; }
      if (t === 0 && s === 0) bodyOnly = true;
      score += best;
    }
    if (!matchedAll) continue;

    if (phrase) {
      if (title === phrase) score += 60;
      else if (title.startsWith(phrase)) score += 30;
      else if (title.includes(phrase)) score += 10;
    }
    if (doc.done) score -= 25; // finished items sink below open ones that match about as well
    if (terms.length === 0) score = 1; // type filter alone: list that type

    hits.push({
      doc,
      score,
      titleRanges: findRanges(doc.title, terms),
      excerpt: bodyOnly && doc.body ? makeExcerpt(doc.body, terms) : undefined,
    });
  }

  hits.sort((a, b) => b.score - a.score || (b.doc.time ?? 0) - (a.doc.time ?? 0) || a.doc.title.localeCompare(b.doc.title));
  return hits.slice(0, limit);
}

/** Groups hits by kind, keeping the best-ranked kinds first. */
export function groupHits(hits: SearchHit[]): { kind: SearchKind; hits: SearchHit[] }[] {
  const groups = new Map<SearchKind, SearchHit[]>();
  for (const hit of hits) {
    const list = groups.get(hit.doc.kind) ?? [];
    list.push(hit);
    groups.set(hit.doc.kind, list);
  }
  return [...groups.entries()].map(([kind, list]) => ({ kind, hits: list }));
}

/** Splits text into plain and highlighted parts for rendering. */
export function splitByRanges(text: string, ranges: Range[]): { text: string; match: boolean }[] {
  const parts: { text: string; match: boolean }[] = [];
  let at = 0;
  for (const [a, b] of ranges) {
    if (a > at) parts.push({ text: text.slice(at, a), match: false });
    if (b > a) parts.push({ text: text.slice(a, b), match: true });
    at = Math.max(at, b);
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false });
  return parts;
}

/** Plain text from markdown/HTML note bodies, for searching and excerpts. */
export function plainText(content: string): string {
  return content
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/[#>*_`~]+/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
