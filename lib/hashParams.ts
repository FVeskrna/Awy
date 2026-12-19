/** Read a query parameter from the hash route, e.g. "id" from "#tasks?id=abc". */
export function hashParam(name: string): string | null {
  const query = window.location.hash.split('?')[1];
  if (!query) return null;
  return new URLSearchParams(query).get(name);
}

/** Drop the query part of the hash route without adding a history entry ("#tasks?id=abc" -> "#tasks"). */
export function clearHashQuery() {
  const [view, query] = window.location.hash.split('?');
  if (query) history.replaceState(null, '', view || '#');
}

/**
 * Calls `onId` with the value of `name` whenever the hash carries it (on mount and on later
 * hashchange events), then removes the query so a reload doesn't reopen it.
 */
export function listenForHashParam(name: string, onValue: (value: string) => void): () => void {
  const check = () => {
    const value = hashParam(name);
    if (value) {
      onValue(value);
      clearHashQuery();
    }
  };
  window.addEventListener('hashchange', check);
  check();
  return () => window.removeEventListener('hashchange', check);
}
