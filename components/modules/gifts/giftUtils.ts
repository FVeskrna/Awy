import { GiftIdea } from './types';

/** Accepts "1 299,50", "1,299.50", "25" etc. Returns null for blank or invalid input. */
export function parsePrice(input: string): number | null {
  const raw = input.replace(/\s/g, '').replace(/[^\d.,-]/g, '');
  if (!raw) return null;
  const lastComma = raw.lastIndexOf(',');
  const lastDot = raw.lastIndexOf('.');
  let normalised: string;
  if (lastComma > lastDot) {
    // Comma is the decimal separator ("1.299,50" or "12,5")
    normalised = raw.replace(/\./g, '').replace(',', '.');
  } else {
    normalised = raw.replace(/,/g, '');
  }
  const value = Number(normalised);
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
}

export function formatPrice(price: number | null, currency: string): string {
  if (price === null) return '';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
}

/** Adds https:// when missing; refuses anything that isn't http(s) so links can't run script. */
export function normaliseLink(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

export function linkLabel(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
}

/** Totals grouped by currency, e.g. ["€120.00", "1 500 Kč"]. */
export function totalsByCurrency(ideas: GiftIdea[]): string[] {
  const sums = new Map<string, number>();
  for (const idea of ideas) {
    if (idea.price === null) continue;
    sums.set(idea.currency, (sums.get(idea.currency) ?? 0) + idea.price);
  }
  return [...sums.entries()].map(([currency, sum]) => formatPrice(sum, currency));
}
