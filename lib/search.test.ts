import { describe, expect, it } from 'vitest';
import { findRanges, groupHits, parseQuery, plainText, searchDocs, SearchDoc, splitByRanges } from './search';

const docs: SearchDoc[] = [
  { id: 't1', kind: 'task', title: 'Send Q1 budget to finance', subtitle: 'Work · Today', hash: '#tasks?id=t1' },
  { id: 't2', kind: 'task', title: 'Budget review (old)', hash: '#tasks?id=t2', done: true },
  { id: 'n1', kind: 'note', title: 'Lisbon trip', body: 'Flights on the 12th. Ask Tomáš about the tram pass and the budget.', hash: '#notes?id=n1' },
  { id: 'p1', kind: 'person', title: 'Tomáš', subtitle: '1 idea', hash: '#gifts?person=p1' },
  { id: 'g1', kind: 'gift', title: 'Ceramic teapot', subtitle: 'For Mom · €45.50', hash: '#gifts?person=mom' },
  { id: 's1', kind: 'snippet', title: 'Deploy script', subtitle: 'bash', body: 'npm run deploy', hash: '#fridge?id=s1' },
];

const ids = (q: string) => searchDocs(docs, q).map(h => h.doc.id);

describe('searchDocs', () => {
  it('returns nothing for an empty query', () => {
    expect(searchDocs(docs, '   ')).toEqual([]);
  });

  it('ignores accents and case', () => {
    expect(ids('tomas')).toContain('p1');
    expect(ids('TOMÁŠ')).toContain('p1');
  });

  it('requires every word to match', () => {
    expect(ids('budget finance')).toEqual(['t1']);
    expect(ids('budget nonsense')).toEqual([]);
  });

  it('ranks title matches above body matches, and done items lower', () => {
    expect(ids('budget')).toEqual(['t1', 't2', 'n1']);
  });

  it('ranks an exact title above a partial one', () => {
    expect(ids('tomas')[0]).toBe('p1');
  });

  it('matches subtitles', () => {
    expect(ids('mom')).toEqual(['g1']);
  });

  it('matches inside words too', () => {
    expect(ids('pot')).toEqual(['g1']);
  });

  it('filters by type prefix', () => {
    expect(ids('t: budget')).toEqual(['t1', 't2']);
    expect(ids('n:budget')).toEqual(['n1']);
    expect(ids('g: tomas')).toEqual(['p1']);
  });

  it('lists a whole type for a prefix alone', () => {
    expect(ids('s:')).toEqual(['s1']);
  });

  it('treats an unknown prefix as normal text', () => {
    expect(ids('x: budget')).toEqual([]);
  });

  it('builds an excerpt with highlights when only the body matched', () => {
    const hit = searchDocs(docs, 'tram').find(h => h.doc.id === 'n1')!;
    expect(hit.excerpt?.text).toContain('tram pass');
    const [a, b] = hit.excerpt!.ranges[0];
    expect(hit.excerpt!.text.slice(a, b)).toBe('tram');
  });

  it('highlights title matches in the original (accented) text', () => {
    const hit = searchDocs(docs, 'tomas')[0];
    expect(hit.titleRanges).toEqual([[0, 5]]);
  });
});

describe('findRanges', () => {
  it('maps matches back to original positions with accents', () => {
    expect(findRanges('Café Tomáš', ['tomas'])).toEqual([[5, 10]]);
  });
  it('merges overlapping matches', () => {
    expect(findRanges('budget', ['bud', 'dget'])).toEqual([[0, 6]]);
  });
});

describe('parseQuery', () => {
  it('splits words and normalises them', () => {
    expect(parseQuery('  Café  Tomáš ')).toEqual({ terms: ['cafe', 'tomas'], kinds: null });
  });
  it('reads type prefixes', () => {
    expect(parseQuery('notes: lisbon').kinds).toEqual(['note']);
  });
});

describe('groupHits', () => {
  it('groups by kind in rank order', () => {
    const groups = groupHits(searchDocs(docs, 'budget'));
    expect(groups.map(g => g.kind)).toEqual(['task', 'note']);
    expect(groups[0].hits).toHaveLength(2);
  });
});

describe('splitByRanges', () => {
  it('splits into plain and matched parts', () => {
    expect(splitByRanges('Ceramic teapot', [[8, 11]])).toEqual([
      { text: 'Ceramic ', match: false },
      { text: 'tea', match: true },
      { text: 'pot', match: false },
    ]);
  });
});

describe('plainText', () => {
  it('strips markdown and HTML', () => {
    expect(plainText('## Goals\n- Ship **mobile** [redesign](https://x.y)<br/>')).toBe('Goals - Ship mobile redesign');
  });
});
