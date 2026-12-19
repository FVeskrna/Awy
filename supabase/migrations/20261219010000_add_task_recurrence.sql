-- Repeating tasks: the repeat rule (lib/recurrence.ts), e.g. {"freq":"weekly","interval":1,"weekdays":[1]}.
-- NULL = doesn't repeat. When a repeating task is completed the app adds the next occurrence as a
-- new task and clears the rule on the completed one.
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS recurrence JSONB;
