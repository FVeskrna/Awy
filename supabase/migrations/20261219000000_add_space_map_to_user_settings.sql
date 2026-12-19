-- Work / Personal spaces: which modules, note folders, task categories and snippet tags belong to
-- Work, Personal or Both. Stored per user so the mapping follows you across devices.
ALTER TABLE public.user_settings ADD COLUMN IF NOT EXISTS space_map JSONB;
