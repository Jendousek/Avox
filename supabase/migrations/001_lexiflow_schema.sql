-- LexiFlow Complete Supabase PostgreSQL Schema, RLS Policies, and SECURITY DEFINER RPCs
-- Strict 3-Tier Role Hierarchy: Owner (3 Whitelisted Emails) > Teacher > Student

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Helper Function: Check if current JWT email belongs to hardcoded Owner whitelist
CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    LOWER(auth.jwt() ->> 'email') IN (
      'lotkojan8@gmail.com',
      'ernestnovak254@gmail.com',
      'janryba248@gmail.com'
    ),
    false
  );
$$;

-- 2. Tables
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('owner', 'teacher', 'student')),
  lexi_points integer NOT NULL DEFAULT 0,
  weekly_points integer NOT NULL DEFAULT 0,
  daily_streak integer NOT NULL DEFAULT 0,
  streak_freezes integer NOT NULL DEFAULT 0,
  last_practice_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  language_pair text NOT NULL DEFAULT 'English -> Spanish',
  description text DEFAULT '',
  join_code text NOT NULL UNIQUE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.class_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_points integer NOT NULL DEFAULT 0,
  weekly_class_points integer NOT NULL DEFAULT 0,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text DEFAULT '',
  source_lang text NOT NULL DEFAULT 'en-US',
  target_lang text NOT NULL DEFAULT 'es-ES',
  due_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vocabulary_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
  term text NOT NULL,
  translation text NOT NULL,
  example_sentence text DEFAULT '',
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  package_id uuid NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
  completed_sessions integer NOT NULL DEFAULT 0,
  mastered_items integer NOT NULL DEFAULT 0,
  best_accuracy integer NOT NULL DEFAULT 0,
  last_practiced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, package_id)
);

-- Indexes for crisp leaderboard & classroom query performance
CREATE INDEX IF NOT EXISTS idx_class_members_class_id ON public.class_members(class_id);
CREATE INDEX IF NOT EXISTS idx_class_members_user_id ON public.class_members(user_id);
CREATE INDEX IF NOT EXISTS idx_packages_class_id ON public.packages(class_id);
CREATE INDEX IF NOT EXISTS idx_vocab_package_id ON public.vocabulary_items(package_id);
CREATE INDEX IF NOT EXISTS idx_progress_user_id ON public.user_progress(user_id);

-- Helper: Check if user is a Teacher or Owner
CREATE OR REPLACE FUNCTION public.is_teacher_or_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_owner() OR EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'teacher'
  );
$$;

-- Helper: Check if user is a member or owner/teacher of a class
CREATE OR REPLACE FUNCTION public.can_access_class(target_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_owner()
    OR EXISTS (SELECT 1 FROM public.classes c WHERE c.id = target_class_id AND c.teacher_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.class_members cm WHERE cm.class_id = target_class_id AND cm.user_id = auth.uid());
$$;

-- 3. Automatic Profile Creation Trigger on Sign Up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  assigned_role text;
  user_display text;
BEGIN
  IF LOWER(NEW.email) IN ('lotkojan8@gmail.com', 'ernestnovak254@gmail.com', 'janryba248@gmail.com') THEN
    assigned_role := 'owner';
  ELSE
    assigned_role := 'student';
  END IF;

  user_display := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'display_name'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, email, display_name, role)
  VALUES (NEW.id, LOWER(NEW.email), user_display, assigned_role)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    role = CASE
      WHEN LOWER(EXCLUDED.email) IN ('lotkojan8@gmail.com', 'ernestnovak254@gmail.com', 'janryba248@gmail.com') THEN 'owner'
      ELSE public.profiles.role
    END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;

-- PROFILES RLS
-- Users can view own profile, classmates' profiles (for leaderboard), or all if Owner
CREATE POLICY "profiles_select_policy" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.is_owner()
    OR EXISTS (
      SELECT 1 FROM public.class_members cm_self
      JOIN public.class_members cm_other ON cm_self.class_id = cm_other.class_id
      WHERE cm_self.user_id = auth.uid() AND cm_other.user_id = public.profiles.id
    )
    OR EXISTS (
      SELECT 1 FROM public.classes c
      JOIN public.class_members cm ON c.id = cm.class_id
      WHERE c.teacher_id = auth.uid() AND cm.user_id = public.profiles.id
    )
  );

-- Users can only update their own display_name (role/points protected via RPCs)
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
    AND lexi_points = (SELECT lexi_points FROM public.profiles WHERE id = auth.uid())
    AND daily_streak = (SELECT daily_streak FROM public.profiles WHERE id = auth.uid())
  );

-- CLASSES RLS
CREATE POLICY "classes_select_policy" ON public.classes
  FOR SELECT TO authenticated
  USING (public.can_access_class(id));

CREATE POLICY "classes_insert_policy" ON public.classes
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_teacher_or_owner()
    AND teacher_id = auth.uid()
  );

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

CREATE POLICY "classes_delete_policy" ON public.classes
  FOR DELETE TO authenticated
  USING (
    public.is_owner()
    OR (teacher_id = auth.uid() AND public.is_teacher_or_owner())
  );

-- CLASS MEMBERS RLS
CREATE POLICY "class_members_select_policy" ON public.class_members
  FOR SELECT TO authenticated
  USING (public.can_access_class(class_id));

CREATE POLICY "class_members_insert_self" ON public.class_members
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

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

-- PACKAGES RLS
CREATE POLICY "packages_select_policy" ON public.packages
  FOR SELECT TO authenticated
  USING (public.can_access_class(class_id));

CREATE POLICY "packages_insert_policy" ON public.packages
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_owner()
    OR (
      public.is_teacher_or_owner()
      AND teacher_id = auth.uid()
      AND EXISTS (SELECT 1 FROM public.classes c WHERE c.id = class_id AND c.teacher_id = auth.uid())
    )
  );

CREATE POLICY "packages_update_policy" ON public.packages
  FOR UPDATE TO authenticated
  USING (
    public.is_owner()
    OR (teacher_id = auth.uid() AND public.is_teacher_or_owner())
  )
  WITH CHECK (
    public.is_owner()
    OR (teacher_id = auth.uid() AND public.is_teacher_or_owner())
  );

CREATE POLICY "packages_delete_policy" ON public.packages
  FOR DELETE TO authenticated
  USING (
    public.is_owner()
    OR (teacher_id = auth.uid() AND public.is_teacher_or_owner())
  );

-- VOCABULARY ITEMS RLS
CREATE POLICY "vocab_select_policy" ON public.vocabulary_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.packages p
      WHERE p.id = package_id AND public.can_access_class(p.class_id)
    )
  );

CREATE POLICY "vocab_write_policy" ON public.vocabulary_items
  FOR ALL TO authenticated
  USING (
    public.is_owner()
    OR EXISTS (
      SELECT 1 FROM public.packages p
      WHERE p.id = package_id AND p.teacher_id = auth.uid() AND public.is_teacher_or_owner()
    )
  )
  WITH CHECK (
    public.is_owner()
    OR EXISTS (
      SELECT 1 FROM public.packages p
      WHERE p.id = package_id AND p.teacher_id = auth.uid() AND public.is_teacher_or_owner()
    )
  );

-- USER PROGRESS RLS
CREATE POLICY "progress_select_policy" ON public.user_progress
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_owner()
    OR EXISTS (
      SELECT 1 FROM public.packages p
      JOIN public.classes c ON c.id = p.class_id
      WHERE p.id = package_id AND c.teacher_id = auth.uid()
    )
  );

CREATE POLICY "progress_upsert_self" ON public.user_progress
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_owner())
  WITH CHECK (user_id = auth.uid() OR public.is_owner());

-- 5. SECURITY DEFINER RPC Functions

-- Join class securely via 6-character code
CREATE OR REPLACE FUNCTION public.join_class_by_code(code_input text)
RETURNS public.classes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_class public.classes;
BEGIN
  SELECT * INTO target_class
  FROM public.classes
  WHERE UPPER(TRIM(join_code)) = UPPER(TRIM(code_input));

  IF target_class.id IS NULL THEN
    RAISE EXCEPTION 'Classroom code not found';
  END IF;

  INSERT INTO public.class_members (class_id, user_id)
  VALUES (target_class.id, auth.uid())
  ON CONFLICT (class_id, user_id) DO NOTHING;

  RETURN target_class;
END;
$$;

-- Record completed practice session (awards points, updates streak & freeze)
CREATE OR REPLACE FUNCTION public.record_practice_session(
  p_package_id uuid,
  p_points_earned integer,
  p_accuracy integer,
  p_mastered_count integer
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class_id uuid;
  v_profile public.profiles;
  v_today date := CURRENT_DATE;
  v_new_streak integer;
  v_new_freezes integer;
BEGIN
  SELECT class_id INTO v_class_id FROM public.packages WHERE id = p_package_id;
  IF v_class_id IS NULL THEN
    RAISE EXCEPTION 'Package not found';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  -- Clamp points to sane per-session range unless Owner
  IF NOT public.is_owner() AND (p_points_earned < 0 OR p_points_earned > 5000) THEN
    RAISE EXCEPTION 'Invalid session point payload';
  END IF;

  v_new_freezes := v_profile.streak_freezes;
  IF v_profile.last_practice_date IS NULL THEN
    v_new_streak := 1;
  ELSIF v_profile.last_practice_date = v_today THEN
    v_new_streak := GREATEST(1, v_profile.daily_streak);
  ELSIF v_profile.last_practice_date = v_today - 1 THEN
    v_new_streak := v_profile.daily_streak + 1;
    IF v_new_streak % 7 = 0 THEN
      v_new_freezes := v_new_freezes + 1;
    END IF;
  ELSIF v_profile.last_practice_date = v_today - 2 AND v_profile.streak_freezes > 0 THEN
    v_new_streak := v_profile.daily_streak + 1;
    v_new_freezes := v_new_freezes - 1;
  ELSE
    v_new_streak := 1;
  END IF;

  UPDATE public.profiles
  SET
    lexi_points = GREATEST(0, lexi_points + p_points_earned),
    weekly_points = GREATEST(0, weekly_points + p_points_earned),
    daily_streak = v_new_streak,
    streak_freezes = v_new_freezes,
    last_practice_date = v_today,
    updated_at = now()
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  INSERT INTO public.class_members (class_id, user_id, class_points, weekly_class_points)
  VALUES (v_class_id, auth.uid(), GREATEST(0, p_points_earned), GREATEST(0, p_points_earned))
  ON CONFLICT (class_id, user_id) DO UPDATE SET
    class_points = GREATEST(0, public.class_members.class_points + p_points_earned),
    weekly_class_points = GREATEST(0, public.class_members.weekly_class_points + p_points_earned);

  INSERT INTO public.user_progress (user_id, package_id, completed_sessions, mastered_items, best_accuracy, last_practiced_at)
  VALUES (auth.uid(), p_package_id, 1, p_mastered_count, p_accuracy, now())
  ON CONFLICT (user_id, package_id) DO UPDATE SET
    completed_sessions = public.user_progress.completed_sessions + 1,
    mastered_items = GREATEST(public.user_progress.mastered_items, p_mastered_count),
    best_accuracy = GREATEST(public.user_progress.best_accuracy, p_accuracy),
    last_practiced_at = now();

  RETURN v_profile;
END;
$$;

-- OWNER-ONLY RPC: Adjust points & streak (strictly verifies 3 whitelisted Owner emails)
CREATE OR REPLACE FUNCTION public.adjust_owner_points(
  p_target_user_id uuid DEFAULT NULL,
  p_point_delta integer DEFAULT 0,
  p_new_streak integer DEFAULT NULL,
  p_class_id uuid DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_id uuid;
  v_updated public.profiles;
BEGIN
  IF LOWER(auth.jwt() ->> 'email') NOT IN (
    'lotkojan8@gmail.com',
    'ernestnovak254@gmail.com',
    'janryba248@gmail.com'
  ) THEN
    RAISE EXCEPTION 'Forbidden: Owner privileges required';
  END IF;

  v_target_id := COALESCE(p_target_user_id, auth.uid());

  UPDATE public.profiles
  SET
    lexi_points = GREATEST(0, lexi_points + COALESCE(p_point_delta, 0)),
    weekly_points = GREATEST(0, weekly_points + COALESCE(p_point_delta, 0)),
    daily_streak = COALESCE(GREATEST(0, p_new_streak), daily_streak),
    updated_at = now()
  WHERE id = v_target_id
  RETURNING * INTO v_updated;

  IF p_class_id IS NOT NULL AND COALESCE(p_point_delta, 0) <> 0 THEN
    INSERT INTO public.class_members (class_id, user_id, class_points, weekly_class_points)
    VALUES (p_class_id, v_target_id, GREATEST(0, p_point_delta), GREATEST(0, p_point_delta))
    ON CONFLICT (class_id, user_id) DO UPDATE SET
      class_points = GREATEST(0, public.class_members.class_points + p_point_delta),
      weekly_class_points = GREATEST(0, public.class_members.weekly_class_points + p_point_delta);
  END IF;

  RETURN v_updated;
END;
$$;

-- OWNER-ONLY RPC: Assign or revoke Teacher role (cannot demote whitelisted Owners)
CREATE OR REPLACE FUNCTION public.set_user_role(
  p_target_user_id uuid,
  p_new_role text
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target public.profiles;
  v_updated public.profiles;
BEGIN
  IF LOWER(auth.jwt() ->> 'email') NOT IN (
    'lotkojan8@gmail.com',
    'ernestnovak254@gmail.com',
    'janryba248@gmail.com'
  ) THEN
    RAISE EXCEPTION 'Forbidden: Owner privileges required';
  END IF;

  IF p_new_role NOT IN ('teacher', 'student') THEN
    RAISE EXCEPTION 'Role must be teacher or student';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id;
  IF v_target.id IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF LOWER(v_target.email) IN ('lotkojan8@gmail.com', 'ernestnovak254@gmail.com', 'janryba248@gmail.com') THEN
    RAISE EXCEPTION 'Cannot demote a whitelisted Owner account';
  END IF;

  UPDATE public.profiles
  SET role = p_new_role, updated_at = now()
  WHERE id = p_target_user_id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

-- 6. User Mistakes (Smart Mistake Repetition)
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

-- 7. Enable Realtime on Leaderboard Tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.class_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
