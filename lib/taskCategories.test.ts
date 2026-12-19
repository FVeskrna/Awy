import { describe, expect, it } from 'vitest';
import { findCategory, mergeCategories } from './taskCategories';

describe('mergeCategories', () => {
  it('merges in order, keeping the first spelling', () => {
    expect(mergeCategories(['Work', 'Awy'], ['AWY', 'Home'], ['work'])).toEqual(['Work', 'Awy', 'Home']);
  });
  it('drops blanks and trims names', () => {
    expect(mergeCategories(['  Home ', '', null, undefined, 'Home'])).toEqual(['Home']);
  });
  it('handles missing lists', () => {
    expect(mergeCategories(null, undefined, ['A'])).toEqual(['A']);
  });
  it('adds categories that only exist on tasks', () => {
    const stored: string[] = [];
    const fromTasks = ['AWY', undefined, 'Errands', 'AWY'];
    expect(mergeCategories(stored, fromTasks)).toEqual(['AWY', 'Errands']);
  });
});

describe('findCategory', () => {
  it('matches ignoring case and spaces', () => {
    expect(findCategory(['Work', 'Awy'], ' AWY ')).toBe('Awy');
    expect(findCategory(['Work'], 'Home')).toBeUndefined();
  });
});
