import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../services/authContext';
import { settingsService } from '../services/settingsService';
import {
  ActiveSpace, Assignment, DEFAULT_SPACE_MAP, SpaceKind, SpaceMap,
  assignmentOf, isKeyVisible, normaliseSpaceMap,
} from '../lib/spaces';

const ACTIVE_KEY = 'awy_active_space'; // per device: you may be in Work on the laptop, Personal on the phone
const MAP_KEY = 'awy_space_map'; // local copy of the synced mapping

interface SpaceContextValue {
  active: ActiveSpace;
  setActive: (space: ActiveSpace) => void;
  map: SpaceMap;
  assign: (kind: SpaceKind, key: string, assignment: Assignment) => void;
  assignmentOf: (kind: SpaceKind, key: string | null | undefined) => Assignment;
  /** Should something in this group (module id, folder, category, tag) show in the active space? */
  isVisible: (kind: SpaceKind, key: string | null | undefined) => boolean;
  isModuleVisible: (moduleId: string) => boolean;
}

const SpaceContext = createContext<SpaceContextValue | undefined>(undefined);

function readLocalMap(): SpaceMap {
  try {
    const raw = localStorage.getItem(MAP_KEY);
    return normaliseSpaceMap(raw ? JSON.parse(raw) : null);
  } catch {
    return normaliseSpaceMap(null);
  }
}

function readActive(): ActiveSpace {
  const v = localStorage.getItem(ACTIVE_KEY);
  return v === 'work' || v === 'personal' ? v : 'all';
}

export const SpaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [active, setActiveState] = useState<ActiveSpace>(readActive);
  const [map, setMap] = useState<SpaceMap>(readLocalMap);

  // Load the synced mapping; keep the local copy if Supabase has none (or the column is missing).
  useEffect(() => {
    if (!user?.uid) return;
    let cancelled = false;
    settingsService.getSpaceMap(user.uid).then(stored => {
      if (cancelled || stored === null) return;
      const next = normaliseSpaceMap(stored);
      setMap(next);
      localStorage.setItem(MAP_KEY, JSON.stringify(next));
    });
    return () => { cancelled = true; };
  }, [user?.uid]);

  const setActive = useCallback((space: ActiveSpace) => {
    setActiveState(space);
    localStorage.setItem(ACTIVE_KEY, space);
  }, []);

  const assign = useCallback((kind: SpaceKind, key: string, assignment: Assignment) => {
    setMap(prev => {
      const next: SpaceMap = { ...prev, [kind]: { ...prev[kind], [key]: assignment } };
      localStorage.setItem(MAP_KEY, JSON.stringify(next));
      if (user?.uid) settingsService.saveSpaceMap(user.uid, next);
      return next;
    });
  }, [user?.uid]);

  const value = useMemo<SpaceContextValue>(() => ({
    active,
    setActive,
    map,
    assign,
    assignmentOf: (kind, key) => assignmentOf(map, kind, key),
    isVisible: (kind, key) => isKeyVisible(map, active, kind, key),
    isModuleVisible: moduleId => isKeyVisible(map, active, 'modules', moduleId),
  }), [active, setActive, map, assign]);

  return <SpaceContext.Provider value={value}>{children}</SpaceContext.Provider>;
};

/** Outside the provider (e.g. isolated tests) everything is visible. */
const fallback: SpaceContextValue = {
  active: 'all',
  setActive: () => {},
  map: DEFAULT_SPACE_MAP,
  assign: () => {},
  assignmentOf: (kind, key) => assignmentOf(DEFAULT_SPACE_MAP, kind, key),
  isVisible: () => true,
  isModuleVisible: () => true,
};

export const useSpace = () => useContext(SpaceContext) ?? fallback;
