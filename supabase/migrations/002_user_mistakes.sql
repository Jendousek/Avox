-- Incremental Migration: Add user_mistakes table for Smart Mistake Repetition
CREATE TABLE IF NOT EXISTS public.user_mistakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  vocab_item_id uuid NOT NULL REFERENCES public.vocabulary_items(id) ON DELETE CASCADE,
  package_id uuid NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
  miss_count integer NOT NULL DEFAULT 1,
  last_missed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, vocab_item_id)
);

CREATE INDEX IF NOT EXISTS idx_user_mistakes_user_id ON public.user_mistakes(user_id);

ALTER TABLE public.user_mistakes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "mistakes_select_self_or_owner" ON public.user_mistakes
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_owner());

CREATE POLICY "mistakes_write_self" ON public.user_mistakes
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_owner())
  WITH CHECK (user_id = auth.uid() OR public.is_owner());
