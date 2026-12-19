import { useState, useEffect, useCallback, useRef } from 'react';
import { GiftIdea, GiftRecipient } from '../types';
import { supabase } from '../../../../lib/supabase';
import { useAuth } from '../../../../services/authContext';
import { readUserData, writeUserData } from '../../../../lib/userStorage';

const STORAGE_KEY = 'awy_gift_ideas';
const SYNC_DEBOUNCE_MS = 600;

// This account's local copy (see lib/userStorage): never shared with another account on the device.
const loadFromStorage = (userId?: string | null): GiftRecipient[] => readUserData<GiftRecipient[]>(STORAGE_KEY, userId) ?? [];
const saveToStorage = (userId: string | null | undefined, recipients: GiftRecipient[]) => writeUserData(STORAGE_KEY, userId, recipients);

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

const inList = (ids: string[]) => `(${ids.map(id => `"${id}"`).join(',')})`;

async function syncToSupabase(recipients: GiftRecipient[], userId: string) {
  const dbRecipients = recipients.map(r => ({
    id: r.id,
    user_id: userId,
    name: r.name,
    created_at: r.createdAt,
    // Only sent once a birthday has been set, so syncing works before the birthday column exists.
    ...(r.birthday !== undefined ? { birthday: r.birthday } : {}),
  }));
  const dbIdeas = recipients.flatMap(r =>
    r.ideas.map(i => ({
      id: i.id,
      user_id: userId,
      recipient_id: r.id,
      description: i.description,
      link: i.link || null,
      price: i.price,
      currency: i.currency,
      created_at: i.createdAt,
    }))
  );

  if (dbRecipients.length > 0) {
    const { error } = await supabase.from('gift_recipients').upsert(dbRecipients);
    if (error) console.error('Error syncing gift recipients:', error);
  }
  if (dbIdeas.length > 0) {
    const { error } = await supabase.from('gift_ideas').upsert(dbIdeas);
    if (error) console.error('Error syncing gift ideas:', error);
  }

  // Reconcile deletions so the next remote load doesn't bring removed rows back.
  let delIdeas = supabase.from('gift_ideas').delete().eq('user_id', userId);
  if (dbIdeas.length > 0) delIdeas = delIdeas.not('id', 'in', inList(dbIdeas.map(i => i.id)));
  const { error: ideaDelError } = await delIdeas;
  if (ideaDelError) console.error('Error pruning gift ideas:', ideaDelError);

  let delRecipients = supabase.from('gift_recipients').delete().eq('user_id', userId);
  if (dbRecipients.length > 0) delRecipients = delRecipients.not('id', 'in', inList(dbRecipients.map(r => r.id)));
  const { error: recipientDelError } = await delRecipients;
  if (recipientDelError) console.error('Error pruning gift recipients:', recipientDelError);
}

export function useGifts() {
  const { user } = useAuth();
  const [recipients, setRecipients] = useState<GiftRecipient[]>(() => loadFromStorage(user?.uid));
  const [loading, setLoading] = useState(true);

  const userIdRef = useRef<string | undefined>(user?.uid);
  userIdRef.current = user?.uid;

  // Only write to the cloud once we've read it successfully. Otherwise a fresh
  // device (empty localStorage) could prune rows it simply hasn't loaded yet.
  const remoteReady = useRef(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSync = useRef<GiftRecipient[] | null>(null);
  const syncChain = useRef<Promise<void>>(Promise.resolve());

  const flushSync = useCallback(() => {
    if (syncTimer.current) {
      clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }
    const data = pendingSync.current;
    pendingSync.current = null;
    const uid = userIdRef.current;
    if (!data || !uid || !remoteReady.current) return;
    // Serialise syncs so an older write can't land after a newer one.
    syncChain.current = syncChain.current
      .then(() => syncToSupabase(data, uid))
      .catch(console.error);
  }, []);

  const scheduleSync = useCallback((data: GiftRecipient[]) => {
    pendingSync.current = data;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(flushSync, SYNC_DEBOUNCE_MS);
  }, [flushSync]);

  useEffect(() => flushSync, [flushSync]);

  useEffect(() => {
    setRecipients(loadFromStorage(user?.uid));
    remoteReady.current = false;
    if (!user?.uid) {
      setLoading(false);
      return;
    }

    supabase
      .from('gift_recipients')
      .select('*, gift_ideas(*)')
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          // Most likely the migration hasn't been applied yet: keep working locally.
          console.warn('Gift Ideas: cloud sync unavailable, using local data only.', error.message);
          setLoading(false);
          return;
        }

        remoteReady.current = true;
        const remote: GiftRecipient[] = (data || []).map((r: any) => ({
          id: r.id,
          name: r.name,
          createdAt: r.created_at,
          birthday: r.birthday ?? undefined,
          ideas: (r.gift_ideas || [])
            .sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)))
            .map((i: any): GiftIdea => ({
              id: i.id,
              description: i.description,
              link: i.link || '',
              price: i.price === null || i.price === undefined ? null : Number(i.price),
              currency: i.currency || 'USD',
              createdAt: i.created_at,
            })),
        }));

        if (remote.length > 0) {
          setRecipients(remote);
          saveToStorage(user.uid, remote);
        } else {
          // Cloud is empty but this device may hold data saved before the
          // tables existed: push it up rather than discarding it.
          const local = loadFromStorage(user.uid);
          if (local.length > 0) scheduleSync(local);
        }
        setLoading(false);
      });
  }, [user?.uid, scheduleSync]);

  const persist = useCallback((updater: (prev: GiftRecipient[]) => GiftRecipient[]) => {
    setRecipients(prev => {
      const next = updater(prev);
      saveToStorage(userIdRef.current, next);
      scheduleSync(next);
      return next;
    });
  }, [scheduleSync]);

  const addRecipient = useCallback((name: string): GiftRecipient => {
    const recipient: GiftRecipient = {
      id: newId(),
      name: name.trim() || 'Untitled',
      createdAt: new Date().toISOString(),
      ideas: [],
    };
    persist(prev => [...prev, recipient]);
    return recipient;
  }, [persist]);

  const renameRecipient = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    persist(prev => prev.map(r => (r.id === id ? { ...r, name: trimmed } : r)));
  }, [persist]);

  const setBirthday = useCallback((id: string, birthday: string | null) => {
    persist(prev => prev.map(r => (r.id === id ? { ...r, birthday } : r)));
  }, [persist]);

  const deleteRecipient = useCallback((id: string) => {
    persist(prev => prev.filter(r => r.id !== id));
  }, [persist]);

  const addIdea = useCallback((recipientId: string, idea: Omit<GiftIdea, 'id' | 'createdAt'>) => {
    const full: GiftIdea = { ...idea, id: newId(), createdAt: new Date().toISOString() };
    persist(prev => prev.map(r => (r.id === recipientId ? { ...r, ideas: [...r.ideas, full] } : r)));
  }, [persist]);

  const updateIdea = useCallback((recipientId: string, ideaId: string, patch: Partial<Omit<GiftIdea, 'id' | 'createdAt'>>) => {
    persist(prev => prev.map(r =>
      r.id === recipientId
        ? { ...r, ideas: r.ideas.map(i => (i.id === ideaId ? { ...i, ...patch } : i)) }
        : r
    ));
  }, [persist]);

  const deleteIdea = useCallback((recipientId: string, ideaId: string) => {
    persist(prev => prev.map(r =>
      r.id === recipientId ? { ...r, ideas: r.ideas.filter(i => i.id !== ideaId) } : r
    ));
  }, [persist]);

  return {
    recipients,
    loading,
    addRecipient,
    renameRecipient,
    setBirthday,
    deleteRecipient,
    addIdea,
    updateIdea,
    deleteIdea,
  };
}
