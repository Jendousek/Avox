-- Group management enhancements: classroom visibility + explicit edit/member-removal RLS policies

ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private'
  CHECK (visibility IN ('private', 'public'));

DROP POLICY IF EXISTS "classes_update_policy" ON public.classes;
CREATE POLICY "classes_update_policy" ON public.classes
  FOR UPDATE TO authenticated
  USING (
    public.is_owner()
    OR (teacher_id = auth.uid() AND public.is_teacher_or_owner())
  )
  WITH CHECK (
    public.is_owner()
    OR (teacher_id = auth.uid() AND public.is_teacher_or_owner())
  );

DROP POLICY IF EXISTS "class_members_delete_policy" ON public.class_members;
CREATE POLICY "class_members_delete_policy" ON public.class_members
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_owner()
    OR EXISTS (
      SELECT 1 FROM public.classes c
      WHERE c.id = class_id AND c.teacher_id = auth.uid()
    )
  );
