-- Birthdays in Gift Ideas (shown in Calendar and on Today, and used for reminders).
ALTER TABLE public.gift_recipients ADD COLUMN IF NOT EXISTS birthday DATE;
