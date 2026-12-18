-- Gift Ideas module: people the user buys gifts for, and ideas per person.

CREATE TABLE IF NOT EXISTS public.gift_recipients (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.gift_recipients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only see and edit their own gift recipients"
    ON public.gift_recipients
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.gift_ideas (
    id TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    recipient_id TEXT NOT NULL REFERENCES public.gift_recipients(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    link TEXT,
    price NUMERIC(12, 2),
    currency TEXT NOT NULL DEFAULT 'USD',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS gift_ideas_recipient_id_idx ON public.gift_ideas (recipient_id);

ALTER TABLE public.gift_ideas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can only see and edit their own gift ideas"
    ON public.gift_ideas
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
