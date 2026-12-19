import { supabase } from '../lib/supabase';
import { normalisePrefs, ReminderPrefs } from '../supabase/functions/send-reminders/digest';

/**
 * Push notifications on this device, and the account's daily-summary preferences.
 * The summary itself is built and sent by the send-reminders Edge Function.
 */

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export type PushAvailability =
  | 'ok'
  | 'not-configured' // this build has no VAPID public key
  | 'unsupported' // browser has no Push API
  | 'needs-install' // iPhone/iPad: only an installed (Home Screen) app can receive push
  | 'dev'; // service worker isn't registered in dev builds

function isIos() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export function pushAvailability(): PushAvailability {
  if (!VAPID_PUBLIC_KEY) return 'not-configured';
  if (import.meta.env.DEV) return 'dev';
  if (isIos() && !isStandalone()) return 'needs-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

const urlBase64ToUint8Array = (base64: string) => {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
};

async function registration(): Promise<ServiceWorkerRegistration> {
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('The app’s service worker isn’t running. Reload AWY and try again.')), 8000));
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushAvailability() !== 'ok') return null;
  try {
    return await (await registration()).pushManager.getSubscription();
  } catch {
    return null;
  }
}

/** Asks for permission (if needed), subscribes this device and stores the subscription. */
export async function enablePushOnThisDevice(userId: string): Promise<void> {
  if (pushAvailability() !== 'ok') throw new Error('Notifications aren’t available here.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications were not allowed. You can allow them in your browser or system settings.');

  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY!) }));
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert({
    user_id: userId,
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh,
    auth: json.keys?.auth,
    user_agent: navigator.userAgent.slice(0, 300),
  }, { onConflict: 'endpoint' });
  if (error) throw new Error(`Couldn’t save this device: ${error.message}`);
}

export async function disablePushOnThisDevice(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export const detectedTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export async function loadReminderPrefs(userId: string): Promise<ReminderPrefs> {
  const { data } = await supabase.from('user_settings').select('reminders').eq('user_id', userId).maybeSingle();
  const prefs = normalisePrefs(data?.reminders);
  return data?.reminders ? prefs : { ...prefs, timezone: detectedTimezone() };
}

export async function saveReminderPrefs(userId: string, prefs: ReminderPrefs): Promise<void> {
  const { error } = await supabase.from('user_settings').upsert({ user_id: userId, reminders: prefs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw new Error(`Couldn’t save: ${error.message}`);
}

/** Sends a test notification to all of the signed-in user's devices; returns how many got it. */
export async function sendTestNotification(): Promise<number> {
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { test: true } });
  if (error) throw new Error('The reminder service didn’t respond. Is the send-reminders function deployed?');
  return (data as { sent?: number })?.sent ?? 0;
}
