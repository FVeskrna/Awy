
import { Note, FolderType } from '../types';

const INITIAL_FOLDERS: FolderType[] = [
  { id: 'Work', name: 'Work', color: 'bg-blue-500' },
  { id: 'Personal', name: 'Personal', color: 'bg-orange-500' },
  { id: 'Ideas', name: 'Ideas', color: 'bg-purple-500' },
  { id: 'Journal', name: 'Journal', color: 'bg-emerald-500' },
];

import { supabase } from '../lib/supabase';
import { loadWithCache, rememberIds, syncCollection, writeCache } from '../lib/dataSafety';



const mapNote = (n: any): Note => ({
  id: n.id,
  title: n.title,
  content: n.content,
  category: n.category,
  isPinned: n.is_pinned,
  createdAt: n.created_at,
});

export const noteService = {
  async getNotes(): Promise<Note[]> {
    const res = await loadWithCache<Note[]>('notes', async () => {
      const { data, error } = await supabase
        .from('notes')
        .select('*')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(mapNote);
    });
    if (!res) return [];
    if (res.fresh) rememberIds('notes', res.data.map(n => n.id));
    return res.data;
  },

  async saveNotes(notes: Note[], userId: string): Promise<void> {
    if (!userId) {
      console.warn('noteService.saveNotes: No user ID');
      return;
    }
    // Only deletes notes that were loaded and have since been removed (see lib/dataSafety).
    const now = new Date().toISOString();
    await syncCollection('notes', notes.map(n => ({
      id: n.id,
      user_id: userId,
      title: n.title,
      content: n.content,
      category: n.category,
      is_pinned: n.isPinned,
      created_at: n.createdAt,
      updated_at: now,
    })));
    await writeCache('notes', notes);
  },

  async getFolders(): Promise<FolderType[]> {
    const res = await loadWithCache<FolderType[]>('folders', async () => {
      const { data, error } = await supabase.from('folders').select('*');
      if (error) throw error;
      return (data || []).map((f: any) => ({ id: f.id, name: f.name, color: f.color }));
    });
    if (!res) return INITIAL_FOLDERS;
    if (res.fresh) rememberIds('folders', res.data.map(f => f.id));
    return res.data.length > 0 ? res.data : INITIAL_FOLDERS;
  },

  async saveFolders(folders: FolderType[], userId: string): Promise<void> {
    if (!userId) {
      console.warn('noteService.saveFolders: No user ID');
      return;
    }
    // Only deletes folders that were loaded and have since been removed (see lib/dataSafety).
    await syncCollection('folders', folders.map(f => ({ id: f.id, user_id: userId, name: f.name, color: f.color })));
    await writeCache('folders', folders);
  },

  async saveNote(note: Note, userId: string): Promise<void> {
    if (!userId) return;

    const dbNote = {
      id: note.id,
      user_id: userId,
      title: note.title,
      content: note.content,
      category: note.category,
      is_pinned: note.isPinned,
      created_at: note.createdAt,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase
      .from('notes')
      .upsert(dbNote);

    if (error) console.error('Error saving single note:', error);
    else rememberIds('notes', [note.id]);
  }
};
