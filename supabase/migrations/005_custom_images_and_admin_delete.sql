-- Migration 005: Custom word images for "Poznej co je na obrázku" (F_visual)
-- and Owner-only global user removal RPC strictly restricted to the 3 admin emails.

ALTER TABLE public.vocabulary_items
  ADD COLUMN IF NOT EXISTS image_url text;

CREATE OR REPLACE FUNCTION public.delete_user_globally(
  p_target_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_email text;
  v_target_email text;
BEGIN
  v_caller_email := LOWER(COALESCE(auth.jwt() ->> 'email', ''));
  IF v_caller_email NOT IN (
    'lotkojan8@gmail.com',
    'ernestnovak254@gmail.com',
    'janryba248@gmail.com'
  ) THEN
    RAISE EXCEPTION 'Forbidden: Only designated admin emails can remove users globally.';
  END IF;

  IF p_target_user_id IS NULL THEN
    RAISE EXCEPTION 'Target user ID is required.';
  END IF;

  IF p_target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot delete your own active administrator account.';
  END IF;

  SELECT email INTO v_target_email
  FROM public.profiles
  WHERE id = p_target_user_id;

  IF v_target_email IS NULL THEN
    RAISE EXCEPTION 'Target user not found.';
  END IF;

  IF LOWER(v_target_email) IN (
    'lotkojan8@gmail.com',
    'ernestnovak254@gmail.com',
    'janryba248@gmail.com'
  ) THEN
    RAISE EXCEPTION 'Cannot delete a designated administrator account.';
  END IF;

  DELETE FROM public.profiles WHERE id = p_target_user_id;

  BEGIN
    DELETE FROM auth.users WHERE id = p_target_user_id;
  EXCEPTION
    WHEN insufficient_privilege OR undefined_table THEN
      NULL;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_user_globally(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_user_globally(uuid) TO authenticated;
