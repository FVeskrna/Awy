// send-reminders: daily push summary of tasks due and upcoming birthdays.
//
// Called two ways:
//  - By the scheduler (pg_cron, every 15 min) with `Authorization: Bearer <CRON_SECRET>`: sends each
//    user whose chosen time has passed today their summary, once per local day.
//  - By the app with `{ "test": true }` and the signed-in user's token: sends a test notification
//    to that user's devices.
//
// Secrets (supabase secrets set …): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase. Deploy with --no-verify-jwt
// (this function checks the caller itself).

import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { buildDigest, DigestPerson, DigestTask, dueNow, normalisePrefs } from './digest.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const env = (name: string) => {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing secret ${name}`);
  return v;
};

interface Payload { title: string; body: string; url: string; tag: string }

/** Sends to every device of a user; removes subscriptions the push service says are gone. */
async function sendToUser(db: SupabaseClient, userId: string, payload: Payload): Promise<number> {
  const { data: subs, error } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId);
  if (error || !subs) return 0;
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 6 * 60 * 60 },
      );
      sent++;
      await db.from('push_subscriptions').update({ last_used_at: new Date().toISOString() }).eq('id', s.id);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await db.from('push_subscriptions').delete().eq('id', s.id); // device unsubscribed or app removed
      } else {
        console.error('push failed', status, (err as Error).message);
      }
    }
  }
  return sent;
}

async function runSchedule(db: SupabaseClient, now: Date) {
  const { data: settings, error } = await db.from('user_settings').select('user_id, reminders').not('reminders', 'is', null);
  if (error) throw error;

  const enabled = (settings ?? []).filter(s => normalisePrefs(s.reminders).enabled);
  const ids = enabled.map(s => s.user_id);
  const lastSent = new Map<string, string>();
  if (ids.length) {
    const { data: log } = await db.from('reminder_log').select('user_id, sent_on').eq('kind', 'daily').in('user_id', ids).order('sent_on', { ascending: false });
    for (const row of log ?? []) if (!lastSent.has(row.user_id)) lastSent.set(row.user_id, row.sent_on);
  }

  let checked = 0, sentUsers = 0, notifications = 0;
  for (const s of enabled) {
    checked++;
    const prefs = normalisePrefs(s.reminders);
    const { due, localDate } = dueNow(prefs, now, lastSent.get(s.user_id) ?? null);
    if (!due) continue;

    // Claim today's summary first, so overlapping runs can't send it twice.
    const { error: claimError } = await db.from('reminder_log').insert({ user_id: s.user_id, kind: 'daily', sent_on: localDate });
    if (claimError) continue;

    let tasks: DigestTask[] = [];
    if (prefs.tasks) {
      const { data } = await db.from('tasks')
        .select('title, due_date')
        .eq('user_id', s.user_id)
        .is('parent_id', null)
        .not('due_date', 'is', null)
        .neq('due_date', '')
        .lte('due_date', localDate)
        .not('status', 'in', '(done,wont_do)');
      tasks = data ?? [];
    }

    let people: DigestPerson[] = [];
    if (prefs.birthdays) {
      // Missing table/column (migrations not run yet) just means no birthdays.
      const { data } = await db.from('gift_recipients').select('name, birthday').eq('user_id', s.user_id).not('birthday', 'is', null);
      people = data ?? [];
    }

    const digest = buildDigest({ prefs, localDate, tasks, people });
    if (!digest) continue;
    const n = await sendToUser(db, s.user_id, { ...digest, url: './#dashboard', tag: `awy-daily-${localDate}` });
    if (n > 0) sentUsers++;
    notifications += n;
  }
  return { checked, sentUsers, notifications };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);

  try {
    webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
    const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const body = await req.json().catch(() => ({}));

    if (body?.test) {
      const { data, error } = await db.auth.getUser(token);
      if (error || !data.user) return json({ error: 'Sign in to send a test notification.' }, 401);
      const sent = await sendToUser(db, data.user.id, {
        title: 'AWY notifications are on',
        body: 'You’ll get a daily summary of tasks due and upcoming birthdays.',
        url: './#dashboard',
        tag: 'awy-test',
      });
      return json({ sent });
    }

    if (!token || token !== env('CRON_SECRET')) return json({ error: 'Unauthorized' }, 401);
    return json(await runSchedule(db, new Date()));
  } catch (err) {
    console.error(err);
    return json({ error: (err as Error).message }, 500);
  }
});
