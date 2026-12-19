import { supabase } from '../lib/supabase';
import { isOwnLocalKey } from '../lib/userStorage';

/** Every table AWY stores your data in. Row-level security limits each one to your own rows. */
export const EXPORT_TABLES = [
  'tasks',
  'notes',
  'folders',
  'snippets',
  'habits',
  'load_entries',
  'meeting_locations',
  'assets',
  'daily_logs',
  'dashboard_layouts',
  'user_settings',
  'system_checks',
  'whiteboards',
  'whiteboard_items',
  'gift_recipients',
  'gift_ideas',
] as const;

const PAGE_SIZE = 1000; // Supabase returns at most 1,000 rows per request by default.

async function exportTable(table: string): Promise<{ rows: unknown[] } | { error: string }> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + PAGE_SIZE - 1);
    if (error) return { error: error.message };
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) return { rows };
  }
}

/** Data some modules keep only in this browser (e.g. Gift Ideas before its tables exist). */
function localData(userId: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith('awy_') || key.startsWith('awy_cache:') || !isOwnLocalKey(key, userId)) continue;
    const raw = localStorage.getItem(key);
    try {
      out[key] = raw === null ? null : JSON.parse(raw);
    } catch {
      out[key] = raw;
    }
  }
  return out;
}

export interface ExportSummary {
  fileName: string;
  rowCount: number;
  failedTables: { table: string; error: string }[];
}

/** Collects all of the signed-in user's data and downloads it as one JSON file. */
export async function exportAllData(): Promise<ExportSummary> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to export your data.');

  const tables: Record<string, unknown> = {};
  const failedTables: ExportSummary['failedTables'] = [];
  let rowCount = 0;

  for (const table of EXPORT_TABLES) {
    const result = await exportTable(table);
    if ('error' in result) {
      failedTables.push({ table, error: result.error });
      tables[table] = { error: result.error };
    } else {
      tables[table] = result.rows;
      rowCount += result.rows.length;
    }
  }

  const exportedAt = new Date().toISOString();
  const payload = {
    app: 'AWY',
    format: 1,
    exportedAt,
    user: { id: session.user.id, email: session.user.email ?? null },
    tables,
    localData: localData(session.user.id),
  };

  const fileName = `awy-export-${exportedAt.slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { fileName, rowCount, failedTables };
}
