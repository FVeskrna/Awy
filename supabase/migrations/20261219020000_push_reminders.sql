-- Push reminders: a daily summary of tasks due and upcoming birthdays, sent by the
-- send-reminders Edge Function.

-- One row per device that turned notifications on.
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_used_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS push_subscriptions_user_id_idx ON public.push_subscriptions (user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own push subscriptions"
    ON public.push_subscriptions
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Reminder preferences, e.g.
-- {"enabled": true, "time": "08:00", "timezone": "Europe/Prague", "tasks": true, "birthdays": true}
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS reminders JSONB;

-- When each user's daily summary was last sent (in their local date), so it goes out once a day.
-- Written only by the Edge Function (service role); no client policies.
CREATE TABLE IF NOT EXISTS public.reminder_log (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    sent_on DATE NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, kind, sent_on)
);

ALTER TABLE public.reminder_log ENABLE ROW LEVEL SECURITY;
