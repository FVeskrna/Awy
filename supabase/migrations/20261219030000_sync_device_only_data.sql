-- Data that used to live only in one browser's localStorage, so it vanished on other devices,
-- in Safari vs the installed app, and after Safari's 7-day storage cleanup.

-- Task categories (the list of category tabs).
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS task_categories TEXT[];

-- Toolbox tools pinned to the dashboard widget.
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS toolbox_pinned_tools TEXT[];

-- Deep Work session history.
CREATE TABLE IF NOT EXISTS public.focus_sessions (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    task_id TEXT,
    task_title TEXT,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    distractions INTEGER NOT NULL DEFAULT 0,
    ended_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS focus_sessions_user_ended_idx ON public.focus_sessions (user_id, ended_at DESC);

ALTER TABLE public.focus_sessions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'focus_sessions') THEN
    CREATE POLICY "Users can only see and edit their own focus sessions" ON public.focus_sessions
      FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
