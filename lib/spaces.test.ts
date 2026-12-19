import { describe, expect, it } from 'vitest';
import { assignmentOf, DEFAULT_SPACE_MAP, guessAssignment, isKeyVisible, isVisibleIn, normaliseSpaceMap } from './spaces';

describe('isVisibleIn', () => {
  it('shows everything in All', () => {
    expect(isVisibleIn('all', 'work')).toBe(true);
    expect(isVisibleIn('all', 'personal')).toBe(true);
  });
  it('shows Both items in either space', () => {
    expect(isVisibleIn('work', 'both')).toBe(true);
    expect(isVisibleIn('personal', 'both')).toBe(true);
  });
  it('hides the other side', () => {
    expect(isVisibleIn('work', 'personal')).toBe(false);
    expect(isVisibleIn('personal', 'work')).toBe(false);
  });
});

describe('assignmentOf', () => {
  const map = normaliseSpaceMap({ taskCategories: { Clients: 'work', Home: 'both' } });

  it('treats missing keys (no category / folder) as Both', () => {
    expect(assignmentOf(map, 'taskCategories', undefined)).toBe('both');
    expect(assignmentOf(map, 'taskCategories', '')).toBe('both');
  });
  it('uses explicit assignments over guesses', () => {
    expect(assignmentOf(map, 'taskCategories', 'Home')).toBe('both');
    expect(assignmentOf(map, 'taskCategories', 'Clients')).toBe('work');
  });
  it('guesses obvious names that were never assigned', () => {
    expect(assignmentOf(map, 'snippetTags', 'Work')).toBe('work');
    expect(assignmentOf(map, 'taskCategories', 'Family')).toBe('personal');
    expect(assignmentOf(map, 'taskCategories', 'React')).toBe('both');
  });
  it('defaults unassigned modules to Both, never guesses', () => {
    expect(assignmentOf(map, 'modules', 'notes')).toBe('both');
    expect(assignmentOf(map, 'modules', 'worklog')).toBe('work');
    expect(assignmentOf(map, 'modules', 'gifts')).toBe('personal');
  });
});

describe('isKeyVisible', () => {
  it('hides a personal folder in Work but keeps unassigned ones', () => {
    const map = normaliseSpaceMap({});
    expect(isKeyVisible(map, 'work', 'noteFolders', 'Journal')).toBe(false);
    expect(isKeyVisible(map, 'work', 'noteFolders', 'Ideas')).toBe(true);
    expect(isKeyVisible(map, 'personal', 'noteFolders', 'Work')).toBe(false);
  });
});

describe('normaliseSpaceMap', () => {
  it('returns the defaults for nothing stored', () => {
    expect(normaliseSpaceMap(null)).toEqual(DEFAULT_SPACE_MAP);
  });
  it('keeps valid entries, drops invalid ones and fills defaults', () => {
    const map = normaliseSpaceMap({ modules: { gifts: 'both', notes: 'nonsense' }, extra: 1 });
    expect(map.modules.gifts).toBe('both');
    expect(map.modules.notes).toBeUndefined();
    expect(map.modules.worklog).toBe('work');
    expect(map.noteFolders.Journal).toBe('personal');
  });
});

describe('guessAssignment', () => {
  it('is case- and space-insensitive', () => {
    expect(guessAssignment('  WORK ')).toBe('work');
    expect(guessAssignment('Personal')).toBe('personal');
  });
});
