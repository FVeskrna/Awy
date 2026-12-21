import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Check, AlertCircle, Send, Smartphone } from 'lucide-react';
import { useAuth } from '../../services/authContext';
import {
  PushAvailability, currentSubscription, detectedTimezone, disablePushOnThisDevice, enablePushOnThisDevice,
  loadReminderPrefs, pushAvailability, saveReminderPrefs, sendTestNotification,
} from '../../services/pushService';
import { ReminderPrefs } from '../../supabase/functions/send-reminders/digest';

const AVAILABILITY_TEXT: Record<Exclude<PushAvailability, 'ok'>, string> = {
  'not-configured': 'Notifications aren’t set up for this deployment yet (missing VITE_VAPID_PUBLIC_KEY).',
  unsupported: 'This browser can’t receive push notifications.',
  'needs-install': 'On iPhone and iPad, notifications only work in the installed app: in Safari tap Share › Add to Home Screen, then open AWY from your Home Screen and come back here.',
  dev: 'Push notifications only work in the deployed app (the service worker isn’t active in development).',
};

export const NotificationsSettings: React.FC = () => {
  const { user } = useAuth();
  const availability = pushAvailability();
  const [prefs, setPrefs] = useState<ReminderPrefs | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!user?.uid) return;
    loadReminderPrefs(user.uid).then(setPrefs).catch(() => setPrefs(null));
    currentSubscription().then(s => setSubscribed(!!s));
  }, [user?.uid]);

  const [timeDraft, setTimeDraft] = useState<string | null>(null);
  const update = async (patch: Partial<ReminderPrefs>) => {
    if (!user?.uid || !prefs) return;
    const next = { ...prefs, ...patch, timezone: detectedTimezone() };
    setPrefs(next);
    try {
      await saveReminderPrefs(user.uid, next);
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message });
    }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (err) {
      setMessage({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const turnOn = () => run(async () => {
    await enablePushOnThisDevice(user!.uid);
    setSubscribed(true);
    if (prefs && !prefs.enabled) await update({ enabled: true });
    setMessage({ kind: 'ok', text: 'Notifications are on for this device.' });
  });

  const turnOff = () => run(async () => {
    await disablePushOnThisDevice();
    setSubscribed(false);
    setMessage({ kind: 'ok', text: 'Notifications are off for this device.' });
  });

  const test = () => run(async () => {
    const n = await sendTestNotification();
    setMessage(n > 0
      ? { kind: 'ok', text: `Test sent to ${n} ${n === 1 ? 'device' : 'devices'}.` }
      : { kind: 'error', text: 'No devices have notifications on yet.' });
  });

  return (
    <div className="max-w-xl mx-auto animate-in slide-in-from-right-4 duration-300">
      <h3 className="text-xl font-black text-workspace-text mb-2">Notifications</h3>
      <p className="text-sm text-workspace-secondary mb-6 leading-relaxed">
        A daily summary of tasks due today, anything overdue, and birthdays coming up (a week before, the day before and on the day).
      </p>

      <section className="mb-8">
        <h4 className="text-sm font-bold text-workspace-text mb-3 flex items-center gap-2"><Smartphone size={16} /> This device</h4>
        {availability !== 'ok' ? (
          <p className="text-sm text-workspace-secondary bg-workspace-sidebar border border-workspace-border rounded-xl p-4 leading-relaxed">{AVAILABILITY_TEXT[availability]}</p>
        ) : (
          <div className="flex items-center justify-between gap-4 bg-white border border-workspace-border rounded-xl p-4">
            <div className="flex items-center gap-3">
              {subscribed ? <Bell size={20} className="text-workspace-accent" /> : <BellOff size={20} className="text-workspace-secondary" />}
              <span className="text-sm font-semibold text-workspace-text">{subscribed ? 'Notifications are on here' : 'Notifications are off here'}</span>
            </div>
            <button
              onClick={subscribed ? turnOff : turnOn}
              disabled={busy || !user}
              className={`h-10 px-4 rounded-xl text-sm font-bold disabled:opacity-50 ${subscribed ? 'border border-workspace-border text-workspace-text' : 'bg-workspace-accent text-white'}`}
            >
              {subscribed ? 'Turn off' : 'Turn on'}
            </button>
          </div>
        )}
      </section>

      <section className="mb-6">
        <h4 className="text-sm font-bold text-workspace-text mb-3">Daily summary</h4>
        {!prefs ? (
          <p className="text-sm text-workspace-secondary">Loading… (if this stays, the reminders migration may not be applied yet)</p>
        ) : (
          <div className="bg-white border border-workspace-border rounded-xl divide-y divide-workspace-border/60">
            <label className="flex items-center justify-between gap-4 p-4 cursor-pointer">
              <span className="text-sm font-semibold text-workspace-text">Send a daily summary</span>
              <input type="checkbox" checked={prefs.enabled} onChange={e => update({ enabled: e.target.checked })} className="w-5 h-5 accent-[#2471ED]" />
            </label>
            <label className="flex items-center justify-between gap-4 p-4">
              <span className="text-sm text-workspace-text">At</span>
              <span className="flex items-center gap-2">
                <input
                  type="time"
                  value={timeDraft ?? prefs.time}
                  // The picker reports every step while scrolling; save once, when the field is left.
                  onChange={e => setTimeDraft(e.target.value)}
                  onBlur={() => { if (timeDraft && timeDraft !== prefs.time) update({ time: timeDraft }); setTimeDraft(null); }}
                  disabled={!prefs.enabled} className="h-9 px-2 rounded-lg border border-workspace-border text-sm font-semibold disabled:opacity-50" />
                <span className="text-xs text-workspace-secondary">{detectedTimezone()}</span>
              </span>
            </label>
            <label className="flex items-center justify-between gap-4 p-4 cursor-pointer">
              <span className="text-sm text-workspace-text">Tasks due today and overdue</span>
              <input type="checkbox" checked={prefs.tasks} onChange={e => update({ tasks: e.target.checked })} disabled={!prefs.enabled} className="w-5 h-5 accent-[#2471ED]" />
            </label>
            <label className="flex items-center justify-between gap-4 p-4 cursor-pointer">
              <span className="text-sm text-workspace-text">Birthdays from Gift Ideas</span>
              <input type="checkbox" checked={prefs.birthdays} onChange={e => update({ birthdays: e.target.checked })} disabled={!prefs.enabled} className="w-5 h-5 accent-[#2471ED]" />
            </label>
          </div>
        )}
        <p className="text-xs text-workspace-secondary mt-2">Nothing is sent on days with nothing due and no birthdays coming up.</p>
      </section>

      <button
        onClick={test}
        disabled={busy || !user}
        className="h-11 px-4 rounded-xl border border-workspace-border text-sm font-bold text-workspace-text flex items-center gap-2 hover:border-workspace-accent disabled:opacity-50"
      >
        <Send size={16} /> Send test notification
      </button>

      {message && (
        <div role={message.kind === 'error' ? 'alert' : 'status'} className={`mt-4 p-3 rounded-xl text-sm flex items-start gap-2 ${message.kind === 'ok' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {message.kind === 'ok' ? <Check size={16} className="mt-0.5 shrink-0" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" />}
          {message.text}
        </div>
      )}
    </div>
  );
};
