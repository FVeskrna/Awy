import { describe, expect, it } from 'vitest';
import { linkLabel, normaliseLink, parsePrice, totalsByCurrency } from './giftUtils';

describe('parsePrice', () => {
  it.each([
    ['25', 25],
    ['45,50', 45.5],
    ['45.50', 45.5],
    ['1 299,50', 1299.5],
    ['1.299,50', 1299.5],
    ['1,299.50', 1299.5],
    ['€ 12', 12],
    ['12.345', 12.35],
  ])('parses %s as %s', (input, expected) => {
    expect(parsePrice(input)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '-5'])('returns null for %j', input => {
    expect(parsePrice(input)).toBeNull();
  });
});

describe('normaliseLink', () => {
  it('adds https:// when missing', () => {
    expect(normaliseLink('example.com/teapot')).toBe('https://example.com/teapot');
  });

  it('keeps http and https links', () => {
    expect(normaliseLink('http://example.com')).toBe('http://example.com/');
  });

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'mailto:a@b.c'])('rejects %s', input => {
    expect(normaliseLink(input)).toBe('');
  });

  it('returns empty for blank input', () => {
    expect(normaliseLink('  ')).toBe('');
  });
});

describe('linkLabel', () => {
  it('shows the host without www', () => {
    expect(linkLabel('https://www.example.com/a/b')).toBe('example.com');
  });
});

describe('totalsByCurrency', () => {
  it('sums per currency and skips ideas without a price', () => {
    const ideas = [
      { id: '1', description: 'a', link: '', price: 10, currency: 'EUR', createdAt: '' },
      { id: '2', description: 'b', link: '', price: 5.5, currency: 'EUR', createdAt: '' },
      { id: '3', description: 'c', link: '', price: null, currency: 'USD', createdAt: '' },
      { id: '4', description: 'd', link: '', price: 3, currency: 'USD', createdAt: '' },
    ];
    expect(totalsByCurrency(ideas)).toHaveLength(2);
  });
});
