
import { Task } from '../types';

import { supabase } from '../lib/supabase';
import { loadWithCache } from '../lib/dataSafety';
import { mergeCategories } from '../lib/taskCategories';

const CATEGORIES_KEY = 'awy_task_categories';

// Helper to get current user ID
const getUserId = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id;
};

export const taskService = {
  async getAll(): Promise<Task[]> {
    // Falls back to this device's last loaded copy when Supabase can't be reached.
    const res = await loadWithCache<Task[]>('tasks', async () => {
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data || []).map((t: any) => ({
        id: t.id,
        parentId: t.parent_id,
        title: t.title,
        isFocused: t.is_focused,
        priority: t.priority,
        estimate: t.estimate,
        dueDate: t.due_date,
        category: t.category,
        status: t.status,
        completed: t.completed,
        createdAt: Number(t.created_at),
        recurrence: t.recurrence ?? undefined,
      }));
    });
    return res?.data ?? [];
  },

  async saveAll(tasks: Task[]): Promise<void> {
    const userId = await getUserId();
    if (!userId) {
      console.warn('taskService.saveAll: No user ID - Cannot persist tasks!');
      alert('Warning: Tasks are not being saved because you are not logged in.');
      return;
    }
    console.log('taskService.saveAll: Saving tasks for user', userId, tasks.length);

    // Similarly inefficient bulk replace/upsert
    const dbTasks = tasks.map(t => ({
      id: t.id,
      user_id: userId,
      parent_id: t.parentId,
      title: t.title,
      is_focused: t.isFocused,
      priority: t.priority,
      estimate: t.estimate,
      due_date: t.dueDate,
      category: t.category, // Save category
      status: t.status, // SAVE STATUS
      completed: t.completed,
      created_at: t.createdAt,
      // Only sent for tasks that repeat (or stop repeating), so saving keeps working before the
      // recurrence column exists (migration 20261219010000).
      ...(t.recurrence !== undefined ? { recurrence: t.recurrence } : {}),
    }));

    const { error } = await supabase
      .from('tasks')
      .upsert(dbTasks);

    if (error) {
      console.error('CRITICAL: Error saving tasks. Details:', JSON.stringify(error, null, 2));
      alert(`Failed to save task: ${error.message} - Check console for details.`);
    }
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase
      .from('tasks')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting task:', error);
      alert('Failed to delete task');
    }
  },

  // Category names. Kept per user in user_settings.task_categories (so they follow you across
  // devices and survive browser storage cleanup), with a local copy for instant/offline reads.
  getCategories(): string[] {
    try {
      const stored = localStorage.getItem(CATEGORIES_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  },

  /** Loads the synced list, merges in this device's list, and uploads anything only known here. */
  async loadCategories(): Promise<string[]> {
    const local = this.getCategories();
    const userId = await getUserId();
    if (!userId) return local;
    const { data, error } = await supabase.from('user_settings').select('task_categories').eq('user_id', userId).maybeSingle();
    if (error) return local; // e.g. column not added yet: keep working from this device's list
    const remote: string[] = data?.task_categories ?? [];
    const merged = mergeCategories(remote, local);
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(merged));
    if (merged.length !== remote.length) await this.saveRemoteCategories(merged);
    return merged;
  },

  saveCategories(categories: string[]) {
    const clean = mergeCategories(categories);
    localStorage.setItem(CATEGORIES_KEY, JSON.stringify(clean));
    this.saveRemoteCategories(clean);
  },

  async saveRemoteCategories(categories: string[]): Promise<void> {
    const userId = await getUserId();
    if (!userId) return;
    const { error } = await supabase
      .from('user_settings')
      .upsert({ user_id: userId, task_categories: categories, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) console.warn('taskService: categories not synced (is the task_categories migration applied?)', error.message);
  }
};
