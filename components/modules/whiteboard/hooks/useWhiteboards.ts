import { useState, useEffect, useCallback, useRef } from 'react';
import { Whiteboard, WhiteboardItem } from '../types';
import { supabase } from '../../../../lib/supabase';
import { useAuth } from '../../../../services/authContext';
import { readUserData, writeUserData } from '../../../../lib/userStorage';

const STORAGE_KEY = 'awy_whiteboards';

// Item drags call updateItems on every pointermove, so the cloud write is debounced.
// localStorage still updates synchronously — local-first behaviour is unchanged.
const SYNC_DEBOUNCE_MS = 800;

// This account's local copy (see lib/userStorage): never shared with another account on the device.
const loadFromStorage = (userId?: string | null): Whiteboard[] => readUserData<Whiteboard[]>(STORAGE_KEY, userId) ?? [];
const saveToStorage = (userId: string | null | undefined, whiteboards: Whiteboard[]) => writeUserData(STORAGE_KEY, userId, whiteboards);

function toDbItem(item: WhiteboardItem, boardId: string, idx: number) {
  return {
    id: item.id,
    whiteboard_id: boardId,
    type: item.type,
    z_index: item.zIndex ?? idx,
    // position fields — x/y are NOT NULL in the DB. Arrows carry their geometry in
    // x1/y1/x2/y2, so mirror the start point rather than sending null.
    x: item.type === 'arrow' ? item.x1 : item.x,
    y: item.type === 'arrow' ? item.y1 : item.y,
    // sticky
    content: item.type === 'sticky' ? item.content : null,
    color: 'color' in item ? (item.color ?? null) : null,
    width: item.type === 'sticky' ? (item.width ?? null) : item.type === 'shape' ? item.width : null,
    height: item.type === 'sticky' ? (item.height ?? null) : item.type === 'shape' ? item.height : null,
    // module_ref
    module_id: item.type === 'module_ref' ? item.moduleId : null,
    ref_id: item.type === 'module_ref' ? item.refId : null,
    // arrow
    x1: item.type === 'arrow' ? item.x1 : null,
    y1: item.type === 'arrow' ? item.y1 : null,
    x2: item.type === 'arrow' ? item.x2 : null,
    y2: item.type === 'arrow' ? item.y2 : null,
    // shape
    shape: item.type === 'shape' ? item.shape : null,
    fill_color: item.type === 'shape' ? (item.fillColor ?? null) : null,
    stroke_color: item.type === 'shape' ? (item.strokeColor ?? null) : null,
  };
}

async function syncToSupabase(whiteboards: Whiteboard[], userId: string, allowPrune: boolean) {
  if (!userId) return;

  const dbBoards = whiteboards.map(w => ({
    id: w.id,
    user_id: userId,
    name: w.name,
    created_at: w.createdAt,
  }));

  if (dbBoards.length > 0) {
    const { error } = await supabase.from('whiteboards').upsert(dbBoards);
    if (error) console.error('Error syncing whiteboards:', error);
  }

  for (const w of whiteboards) {
    const dbItems = w.items.map((item, idx) => toDbItem(item, w.id, idx));

    if (dbItems.length > 0) {
      const { error } = await supabase.from('whiteboard_items').upsert(dbItems);
      if (error) console.error('Error syncing whiteboard items:', error);
    }

    // Reconcile deletions: drop any rows for this board that no longer exist locally.
    // Without this, the remote fetch on next load resurrects deleted items. Only once this device
    // has loaded the boards from Supabase: otherwise a stale local copy would delete items added
    // elsewhere.
    if (!allowPrune) continue;
    let del = supabase.from('whiteboard_items').delete().eq('whiteboard_id', w.id);
    if (dbItems.length > 0) {
      const idList = dbItems.map(i => `"${i.id}"`).join(',');
      del = del.not('id', 'in', `(${idList})`);
    }
    const { error } = await del;
    if (error) console.error('Error pruning whiteboard items:', error);
  }
}

function mapDbItemToItem(item: any, idx: number): WhiteboardItem | null {
  const zIndex = item.z_index ?? idx;

  if (item.type === 'sticky') {
    return {
      id: item.id,
      type: 'sticky',
      x: item.x ?? 0,
      y: item.y ?? 0,
      color: item.color || 'yellow',
      content: item.content || '',
      width: item.width ?? undefined,
      height: item.height ?? undefined,
      zIndex,
    };
  }

  if (item.type === 'module_ref') {
    return {
      id: item.id,
      type: 'module_ref',
      x: item.x ?? 0,
      y: item.y ?? 0,
      moduleId: item.module_id,
      refId: item.ref_id,
      color: item.color || undefined,
      zIndex,
    };
  }

  if (item.type === 'arrow') {
    return {
      id: item.id,
      type: 'arrow',
      x1: item.x1 ?? 0,
      y1: item.y1 ?? 0,
      x2: item.x2 ?? 100,
      y2: item.y2 ?? 100,
      color: item.color ?? undefined,
      zIndex,
    };
  }

  if (item.type === 'shape') {
    return {
      id: item.id,
      type: 'shape',
      x: item.x ?? 0,
      y: item.y ?? 0,
      width: item.width ?? 200,
      height: item.height ?? 150,
      shape: item.shape ?? 'rectangle',
      fillColor: item.fill_color ?? undefined,
      strokeColor: item.stroke_color ?? undefined,
      zIndex,
    };
  }

  return null;
}

// Migrate items from localStorage that may not have zIndex
function migrateItems(items: WhiteboardItem[]): WhiteboardItem[] {
  return items.map((item, idx) => ({
    ...item,
    zIndex: (item as any).zIndex ?? idx,
  }));
}

export function useWhiteboards() {
  const { user } = useAuth();
  const [whiteboards, setWhiteboards] = useState<Whiteboard[]>([]);
  const [loading, setLoading] = useState(true);

  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSync = useRef<Whiteboard[] | null>(null);
  const userIdRef = useRef<string | undefined>(user?.uid);
  userIdRef.current = user?.uid;
  const remoteReady = useRef(false);

  // Stable across renders, so the unmount effect below only fires on unmount.
  const flushSync = useCallback(() => {
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }
    const boards = pendingSync.current;
    pendingSync.current = null;
    const uid = userIdRef.current;
    if (boards && uid) syncToSupabase(boards, uid, remoteReady.current).catch(console.error);
  }, []);

  const scheduleSync = useCallback((boards: Whiteboard[]) => {
    pendingSync.current = boards;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(flushSync, SYNC_DEBOUNCE_MS);
  }, [flushSync]);

  // Don't lose an in-flight edit when navigating away mid-debounce.
  useEffect(() => flushSync, [flushSync]);

  useEffect(() => {
    remoteReady.current = false;
    const local = loadFromStorage(user?.uid);
    // Migrate any boards missing zIndex
    const migrated = local.map(w => ({ ...w, items: migrateItems(w.items) }));
    setWhiteboards(migrated);

    if (!user?.uid) {
      setLoading(false);
      return;
    }

    supabase
      .from('whiteboards')
      .select('*, whiteboard_items(*)')
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (!error) remoteReady.current = true;
        if (!error && data && data.length > 0) {
          const remote: Whiteboard[] = data.map((w: any) => ({
            id: w.id,
            name: w.name,
            createdAt: w.created_at,
            items: (w.whiteboard_items || [])
              .sort((a: any, b: any) => (a.z_index ?? 0) - (b.z_index ?? 0))
              .map((item: any, idx: number) => mapDbItemToItem(item, idx))
              .filter(Boolean) as WhiteboardItem[],
          }));
          setWhiteboards(remote);
          saveToStorage(user.uid, remote);
        }
        setLoading(false);
      });
  }, [user?.uid]);

  const persist = useCallback(
    (updated: Whiteboard[]) => {
      setWhiteboards(updated);
      saveToStorage(user?.uid, updated);
      if (user?.uid) scheduleSync(updated);
    },
    [user?.uid, scheduleSync]
  );

  const createWhiteboard = useCallback(
    (name: string): Whiteboard => {
      const newBoard: Whiteboard = {
        id: `wb_${Date.now()}`,
        name: name.trim() || 'Untitled Board',
        createdAt: new Date().toISOString(),
        items: [],
      };
      persist([...whiteboards, newBoard]);
      return newBoard;
    },
    [whiteboards, persist]
  );

  const deleteWhiteboard = useCallback(
    async (id: string) => {
      persist(whiteboards.filter(w => w.id !== id));
      if (user?.uid) {
        await supabase.from('whiteboard_items').delete().eq('whiteboard_id', id);
        await supabase.from('whiteboards').delete().eq('id', id);
      }
    },
    [whiteboards, persist, user?.uid]
  );

  const renameWhiteboard = useCallback(
    (id: string, name: string) => {
      persist(whiteboards.map(w => (w.id === id ? { ...w, name } : w)));
    },
    [whiteboards, persist]
  );

  const updateItems = useCallback(
    (boardId: string, items: WhiteboardItem[]) => {
      persist(whiteboards.map(w => (w.id === boardId ? { ...w, items } : w)));
    },
    [whiteboards, persist]
  );

  return {
    whiteboards,
    loading,
    createWhiteboard,
    deleteWhiteboard,
    renameWhiteboard,
    updateItems,
  };
}
