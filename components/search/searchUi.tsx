import React from 'react';
import { CheckSquare, FileText, Code2, Gift, User, LayoutTemplate, Receipt, ListTodo, Layers } from 'lucide-react';
import { Range, SearchHit, SearchKind, splitByRanges } from '../../lib/search';

export const KIND_ICON: Record<SearchKind, React.ElementType> = {
  task: CheckSquare,
  note: FileText,
  snippet: Code2,
  gift: Gift,
  person: User,
  board: LayoutTemplate,
  asset: Receipt,
  habit: ListTodo,
  worklog: Layers,
};

/** Text with the matched parts wrapped in <mark>. */
export const Highlight: React.FC<{ text: string; ranges: Range[]; markClassName: string }> = ({ text, ranges, markClassName }) => (
  <>
    {splitByRanges(text, ranges).map((part, i) =>
      part.match ? <mark key={i} className={markClassName}>{part.text}</mark> : <React.Fragment key={i}>{part.text}</React.Fragment>
    )}
  </>
);

/** The secondary line for a hit: the body excerpt when the body matched, otherwise the subtitle. */
export const HitDetail: React.FC<{ hit: SearchHit; markClassName: string }> = ({ hit, markClassName }) =>
  hit.excerpt
    ? <Highlight text={hit.excerpt.text} ranges={hit.excerpt.ranges} markClassName={markClassName} />
    : <>{hit.doc.subtitle}</>;

/** Opens a search result: hash routes switch the view and the module opens the item. */
export function openHit(hit: SearchHit) {
  if (window.location.hash === hit.doc.hash) {
    // Same route: nudge listeners so the module reacts anyway.
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hit.doc.hash;
  }
}
