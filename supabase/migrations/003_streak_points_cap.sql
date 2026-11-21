-- Raise per-session point cap to support exponential streak milestone bonuses (45, 50, 55, ...)
-- and add award_practice_points for persisting points when exiting mid-session without inflating completed_sessions.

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

  IF NOT public.is_owner() AND (p_points_earned < 0 OR p_points_earned > 1000000) THEN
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

CREATE OR REPLACE FUNCTION public.award_practice_points(
  p_package_id uuid,
  p_points_earned integer
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class_id uuid;
  v_profile public.profiles;
BEGIN
  IF p_points_earned <= 0 THEN
    SELECT * INTO v_profile FROM public.profiles WHERE id = auth.uid();
    RETURN v_profile;
  END IF;

  SELECT class_id INTO v_class_id FROM public.packages WHERE id = p_package_id;
  IF v_class_id IS NULL THEN
    RAISE EXCEPTION 'Package not found';
  END IF;

  IF NOT public.is_owner() AND p_points_earned > 1000000 THEN
    RAISE EXCEPTION 'Invalid point payload';
  END IF;

  UPDATE public.profiles
  SET
    lexi_points = GREATEST(0, lexi_points + p_points_earned),
    weekly_points = GREATEST(0, weekly_points + p_points_earned),
    updated_at = now()
  WHERE id = auth.uid()
  RETURNING * INTO v_profile;

  INSERT INTO public.class_members (class_id, user_id, class_points, weekly_class_points)
  VALUES (v_class_id, auth.uid(), p_points_earned, p_points_earned)
  ON CONFLICT (class_id, user_id) DO UPDATE SET
    class_points = GREATEST(0, public.class_members.class_points + p_points_earned),
    weekly_class_points = GREATEST(0, public.class_members.weekly_class_points + p_points_earned);

  RETURN v_profile;
END;
$$;
