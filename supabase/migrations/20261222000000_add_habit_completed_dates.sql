-- Every day a habit was ticked, so past days can be edited and the streak counted from them.
-- NULL means "not recorded yet": the app fills it in from the old streak counter.
ALTER TABLE public.habits ADD COLUMN IF NOT EXISTS completed_dates DATE[];
