-- Group management: only the group creator (teacher_id) or the platform owner
-- may edit a group or remove other members. Regular members may only remove
-- their own membership (leave the group). Idempotent so it can be re-run safely.

BEGIN;

ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.classes TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.class_members TO authenticated;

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
      WHERE c.id = class_members.class_id
        AND c.teacher_id = auth.uid()
    )
  );

COMMIT;
