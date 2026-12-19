/** Task category names: trimmed, unique ignoring case ("Awy" and "AWY" are the same category). */

const key = (name: string) => name.trim().toLocaleLowerCase();

/** Merges lists in order, keeping the first spelling of each name and dropping blanks and duplicates. */
export function mergeCategories(...lists: (readonly (string | null | undefined)[] | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const raw of list ?? []) {
      const name = raw?.trim();
      if (!name || seen.has(key(name))) continue;
      seen.add(key(name));
      out.push(name);
    }
  }
  return out;
}

/** The existing category matching `name` ignoring case and surrounding spaces, if any. */
export function findCategory(categories: readonly string[], name: string): string | undefined {
  const k = key(name);
  return categories.find(c => key(c) === k);
}
