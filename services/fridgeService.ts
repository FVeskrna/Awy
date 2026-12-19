import { Snippet } from '../types';

import { supabase } from '../lib/supabase';
import { loadWithCache, rememberIds, syncCollection, writeCache } from '../lib/dataSafety';



const mapSnippet = (s: any): Snippet => ({
  id: s.id,
  title: s.title,
  content: s.content,
  language: s.language,
  tag: s.tag,
  updatedAt: Number(s.updated_at),
  isPinned: s.is_pinned ?? false,
});

export const fridgeService = {
  async getAll(): Promise<Snippet[]> {
    const res = await loadWithCache<Snippet[]>('snippets', async () => {
      const { data, error } = await supabase
        .from('snippets')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(mapSnippet);
    });
    if (!res) return [];
    if (res.fresh) rememberIds('snippets', res.data.map(s => s.id));
    return res.data;
  },

  async saveAll(snippets: Snippet[]): Promise<void> {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) {
      console.warn('fridgeService.saveAll: No active session/user ID - Cannot persist snippets!');
      return;
    }

    // Only deletes snippets that were loaded and have since been removed (see lib/dataSafety).
    await syncCollection('snippets', snippets.map(s => ({
      id: s.id,
      user_id: userId,
      title: s.title,
      content: s.content,
      language: s.language,
      tag: s.tag,
      updated_at: s.updatedAt,
      is_pinned: s.isPinned ?? false,
    })));
    await writeCache('snippets', snippets);
  },

  /** Upsert a single snippet without touching the others (saveAll prunes anything not in its list). */
  async saveOne(snippet: Snippet): Promise<boolean> {
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) return false;

    const { error } = await supabase.from('snippets').upsert({
      id: snippet.id,
      user_id: userId,
      title: snippet.title,
      content: snippet.content,
      language: snippet.language,
      tag: snippet.tag,
      updated_at: snippet.updatedAt,
      is_pinned: snippet.isPinned ?? false,
    });
    if (error) {
      console.error('Error saving snippet:', error);
      return false;
    }
    rememberIds('snippets', [snippet.id]);
    return true;
  },

  createSnippet(title: string, content: string, language: string, tag: string): Snippet {
    return {
      id: Math.random().toString(36).substring(2, 9),
      title,
      content,
      language,
      tag,
      updatedAt: Date.now()
    };
  }
};