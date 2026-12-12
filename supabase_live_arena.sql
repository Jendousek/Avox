-- AVOX Live Arena — Ready-to-Paste Supabase SQL Migration
-- Paste into Supabase SQL Editor and click "Run" to enable multi-device online Live Arena sync.
-- Prerequisite: base schema (001_lexiflow_schema.sql with profiles, classes, packages, is_owner, is_teacher_or_owner).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

BEGIN;

-- 1. Live Sessions Table (public/lobby metadata + non-spoiler prompt/reveal state)
CREATE TABLE IF NOT EXISTS public.live_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pin text NOT NULL UNIQUE CHECK (char_length(pin) = 6),
  host_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  host_name text NOT NULL DEFAULT '',
  package_id uuid NOT NULL REFERENCES public.packages(id) ON DELETE CASCADE,
  class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  title text NOT NULL,
  target_lang text NOT NULL DEFAULT 'en-US',
  status text NOT NULL DEFAULT 'LOBBY'
    CHECK (status IN ('LOBBY', 'QUESTION_INTRO', 'ANSWERING', 'ROUND_RESULT', 'PODIUM', 'CLOSED')),
  current_question_index integer NOT NULL DEFAULT 0,
  total_questions integer NOT NULL DEFAULT 0,
  phase_started_at timestamptz NOT NULL DEFAULT now(),
  phase_deadline_at timestamptz,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  current_prompt_public jsonb,
  last_round_reveal jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '6 hours')
);

-- 2. Private Question Bank (NEVER readable by regular players; accessed only by host or SECURITY DEFINER RPCs)
CREATE TABLE IF NOT EXISTS public.live_session_questions (
  session_id uuid PRIMARY KEY REFERENCES public.live_sessions(id) ON DELETE CASCADE,
  questions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Live Players (supports both signed-in AVOX users and PIN-only guest participants)
CREATE TABLE IF NOT EXISTS public.live_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.live_sessions(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  nickname text NOT NULL CHECK (char_length(trim(nickname)) BETWEEN 1 AND 32),
  player_token_hash text NOT NULL,
  score integer NOT NULL DEFAULT 0,
  streak integer NOT NULL DEFAULT 0,
  best_streak integer NOT NULL DEFAULT 0,
  correct_count integer NOT NULL DEFAULT 0,
  answered_count integer NOT NULL DEFAULT 0,
  total_response_ms integer NOT NULL DEFAULT 0,
  is_kicked boolean NOT NULL DEFAULT false,
  is_connected boolean NOT NULL DEFAULT true,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Live Answers (1 answer per player per question)
CREATE TABLE IF NOT EXISTS public.live_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.live_sessions(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.live_players(id) ON DELETE CASCADE,
  question_index integer NOT NULL,
  vocab_item_id text NOT NULL,
  submitted_option_index integer,
  submitted_text text,
  is_correct boolean NOT NULL DEFAULT false,
  points_awarded integer NOT NULL DEFAULT 0,
  response_ms integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, player_id, question_index)
);

CREATE INDEX IF NOT EXISTS idx_live_sessions_pin ON public.live_sessions(pin);
CREATE INDEX IF NOT EXISTS idx_live_sessions_host ON public.live_sessions(host_user_id);
CREATE INDEX IF NOT EXISTS idx_live_players_session ON public.live_players(session_id);
CREATE INDEX IF NOT EXISTS idx_live_answers_session_q ON public.live_answers(session_id, question_index);

-- Enable RLS on all Live Arena tables
ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_session_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_answers ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.live_sessions TO anon, authenticated;
GRANT SELECT ON public.live_players TO anon, authenticated;
GRANT SELECT ON public.live_answers TO anon, authenticated;

-- RLS Policies
DROP POLICY IF EXISTS "live_sessions_select_active" ON public.live_sessions;
CREATE POLICY "live_sessions_select_active" ON public.live_sessions
  FOR SELECT TO anon, authenticated
  USING (expires_at > now() OR host_user_id = auth.uid() OR public.is_owner());

DROP POLICY IF EXISTS "live_session_questions_host_only" ON public.live_session_questions;
CREATE POLICY "live_session_questions_host_only" ON public.live_session_questions
  FOR SELECT TO authenticated
  USING (
    public.is_owner()
    OR EXISTS (
      SELECT 1 FROM public.live_sessions s
      WHERE s.id = session_id AND s.host_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "live_players_select_active" ON public.live_players;
CREATE POLICY "live_players_select_active" ON public.live_players
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.live_sessions s
      WHERE s.id = session_id AND s.expires_at > now()
    )
  );

-- Players and hosts can inspect answers ONLY once the round has left ANSWERING (prevents early answer spying)
DROP POLICY IF EXISTS "live_answers_select_after_round" ON public.live_answers;
CREATE POLICY "live_answers_select_after_round" ON public.live_answers
  FOR SELECT TO anon, authenticated
  USING (
    public.is_owner()
    OR EXISTS (
      SELECT 1 FROM public.live_sessions s
      WHERE s.id = session_id
        AND (
          s.host_user_id = auth.uid()
          OR (
            s.status IN ('ROUND_RESULT', 'PODIUM')
            OR question_index < s.current_question_index
          )
        )
    )
  );

-- Helper: Normalize answer text on the server matching AVOX's diacritics rules
CREATE OR REPLACE FUNCTION public.normalize_live_answer(raw_text text, lenient boolean)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(
    CASE
      WHEN lenient THEN translate(
        lower(trim(COALESCE(raw_text, ''))),
        'áčďéěíňóřšťúůýžáàâäãåçéèêëíìîïñóòôöõúùûüýÿß',
        'acdeeinorstuuyzaaaaaaceeeeiiiinooooouuuuyys'
      )
      ELSE lower(trim(COALESCE(raw_text, '')))
    END,
    '\s+',
    ' ',
    'g'
  );
$$;

-- Helper: Check if caller is authorized to host a given package / class
CREATE OR REPLACE FUNCTION public.can_host_live_package(p_package_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_owner()
    OR public.is_teacher_or_owner()
    OR EXISTS (
      SELECT 1 FROM public.packages p
      LEFT JOIN public.classes c ON c.id = p.class_id
      WHERE p.id = p_package_id
        AND (p.teacher_id = auth.uid() OR c.teacher_id = auth.uid())
    )
  );
$$;

-- RPC 1: Create Live Session (Authorized host/teacher/owner only)
CREATE OR REPLACE FUNCTION public.create_live_session(
  p_package_id uuid,
  p_class_id uuid DEFAULT NULL,
  p_settings jsonb DEFAULT '{}'::jsonb,
  p_questions jsonb DEFAULT '[]'::jsonb
)
RETURNS public.live_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_pkg public.packages;
  v_host public.profiles;
  v_pin text;
  v_tries integer := 0;
  v_q_count integer;
  v_session public.live_sessions;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required to host a Live Arena room.';
  END IF;

  IF NOT public.can_host_live_package(p_package_id) THEN
    RAISE EXCEPTION 'Forbidden: Only teachers, package creators, or admins can host a Live Arena session.';
  END IF;

  SELECT * INTO v_pkg FROM public.packages WHERE id = p_package_id;
  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Vocabulary package not found.';
  END IF;

  SELECT * INTO v_host FROM public.profiles WHERE id = auth.uid();
  v_q_count := COALESCE(jsonb_array_length(p_questions), 0);
  IF v_q_count < 1 THEN
    RAISE EXCEPTION 'Cannot start Live Arena with an empty vocabulary set.';
  END IF;

  LOOP
    v_tries := v_tries + 1;
    v_pin := lpad((floor(random() * 900000) + 100000)::integer::text, 6, '0');
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.live_sessions WHERE pin = v_pin AND status <> 'CLOSED' AND expires_at > now()
    ) OR v_tries > 25;
  END LOOP;

  -- Close expired PIN collisions if any
  DELETE FROM public.live_sessions WHERE pin = v_pin AND (status = 'CLOSED' OR expires_at <= now());

  INSERT INTO public.live_sessions (
    pin,
    host_user_id,
    host_name,
    package_id,
    class_id,
    title,
    target_lang,
    status,
    current_question_index,
    total_questions,
    settings,
    current_prompt_public,
    last_round_reveal
  ) VALUES (
    v_pin,
    auth.uid(),
    COALESCE(v_host.display_name, 'Host'),
    v_pkg.id,
    COALESCE(p_class_id, v_pkg.class_id),
    v_pkg.title,
    v_pkg.target_lang,
    'LOBBY',
    0,
    v_q_count,
    COALESCE(p_settings, '{}'::jsonb),
    NULL,
    NULL
  )
  RETURNING * INTO v_session;

  INSERT INTO public.live_session_questions (session_id, questions_json)
  VALUES (v_session.id, p_questions);

  RETURN v_session;
END;
$$;

-- RPC 2: Join or Rejoin Live Session (Supports authenticated & anon guest participants via PIN)
CREATE OR REPLACE FUNCTION public.join_live_session(
  p_pin text,
  p_nickname text,
  p_existing_player_id uuid DEFAULT NULL,
  p_player_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_pin text := regexp_replace(COALESCE(p_pin, ''), '\s+', '', 'g');
  v_clean_nick text := trim(COALESCE(p_nickname, ''));
  v_session public.live_sessions;
  v_player public.live_players;
  v_raw_token text;
  v_token_hash text;
  v_allow_late boolean;
BEGIN
  IF char_length(v_clean_pin) <> 6 THEN
    RAISE EXCEPTION 'Zadejte platný 6místný PIN kód.';
  END IF;

  SELECT * INTO v_session
  FROM public.live_sessions
  WHERE pin = v_clean_pin AND expires_at > now();

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Live místnost s tímto PIN kódem nebyla nalezena.';
  END IF;

  IF v_session.status = 'CLOSED' THEN
    RAISE EXCEPTION 'Tato Live místnost byla již ukončena.';
  END IF;

  -- Try reconnect if existing player credentials were supplied
  IF p_existing_player_id IS NOT NULL AND COALESCE(p_player_token, '') <> '' THEN
    v_token_hash := encode(digest(p_player_token, 'sha256'), 'hex');
    SELECT * INTO v_player
    FROM public.live_players
    WHERE id = p_existing_player_id
      AND session_id = v_session.id
      AND player_token_hash = v_token_hash;

    IF v_player.id IS NOT NULL THEN
      IF v_player.is_kicked THEN
        RAISE EXCEPTION 'Byl jsi odebrán hostitelem z této místnosti.';
      END IF;
      UPDATE public.live_players
      SET is_connected = true, last_seen_at = now()
      WHERE id = v_player.id
      RETURNING * INTO v_player;

      RETURN jsonb_build_object(
        'session', to_jsonb(v_session),
        'player', to_jsonb(v_player),
        'player_token', p_player_token
      );
    END IF;
  END IF;

  IF char_length(v_clean_nick) < 1 OR char_length(v_clean_nick) > 32 THEN
    RAISE EXCEPTION 'Přezdívka musí mít 1 až 32 znaků.';
  END IF;

  IF v_session.status = 'PODIUM' THEN
    RAISE EXCEPTION 'Tato hra již skončila.';
  END IF;

  v_allow_late := COALESCE((v_session.settings ->> 'allowLateJoin')::boolean, true);
  IF v_session.status <> 'LOBBY' AND NOT v_allow_late THEN
    RAISE EXCEPTION 'Hra již běží a pozdní připojení je vypnuto.';
  END IF;

  v_raw_token := encode(gen_random_bytes(24), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  INSERT INTO public.live_players (
    session_id,
    user_id,
    nickname,
    player_token_hash
  ) VALUES (
    v_session.id,
    auth.uid(),
    v_clean_nick,
    v_token_hash
  )
  RETURNING * INTO v_player;

  RETURN jsonb_build_object(
    'session', to_jsonb(v_session),
    'player', to_jsonb(v_player),
    'player_token', v_raw_token
  );
END;
$$;

-- RPC 3: Host Advance State Machine (strict host or owner authorization)
CREATE OR REPLACE FUNCTION public.host_advance_live_session(
  p_session_id uuid,
  p_action text,
  p_expected_index integer DEFAULT NULL
)
RETURNS public.live_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.live_sessions;
  v_questions jsonb;
  v_q jsonb;
  v_public_prompt jsonb;
  v_next_idx integer;
  v_timer_sec integer;
  v_intro_sec integer;
  v_opt_counts jsonb;
  v_total_answers integer;
  v_total_players integer;
  v_opt_len integer;
  v_i integer;
  v_cnt integer;
BEGIN
  SELECT * INTO v_session FROM public.live_sessions WHERE id = p_session_id FOR UPDATE;
  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Live session not found.';
  END IF;

  IF auth.uid() IS NULL OR (v_session.host_user_id <> auth.uid() AND NOT public.is_owner()) THEN
    RAISE EXCEPTION 'Forbidden: Only the room host or admin can control this session.';
  END IF;

  IF p_expected_index IS NOT NULL AND v_session.current_question_index <> p_expected_index AND p_action <> 'close' THEN
    RETURN v_session;
  END IF;

  SELECT questions_json INTO v_questions
  FROM public.live_session_questions
  WHERE session_id = p_session_id;

  v_timer_sec := GREATEST(5, LEAST(60, COALESCE((v_session.settings ->> 'timerSeconds')::integer, 15)));
  v_intro_sec := GREATEST(1, LEAST(8, COALESCE((v_session.settings ->> 'introSeconds')::integer, 3)));

  IF p_action = 'start' AND v_session.status = 'LOBBY' THEN
    v_q := v_questions -> 0;
    v_public_prompt := v_q - 'correctIndex' - 'correctText';
    UPDATE public.live_sessions
    SET
      status = 'QUESTION_INTRO',
      current_question_index = 0,
      phase_started_at = now(),
      phase_deadline_at = now() + make_interval(secs => v_intro_sec),
      current_prompt_public = v_public_prompt,
      last_round_reveal = NULL,
      updated_at = now()
    WHERE id = p_session_id
    RETURNING * INTO v_session;
    RETURN v_session;
  END IF;

  IF p_action = 'open_answering' AND v_session.status = 'QUESTION_INTRO' THEN
    UPDATE public.live_sessions
    SET
      status = 'ANSWERING',
      phase_started_at = now(),
      phase_deadline_at = now() + make_interval(secs => v_timer_sec),
      updated_at = now()
    WHERE id = p_session_id
    RETURNING * INTO v_session;
    RETURN v_session;
  END IF;

  IF p_action = 'reveal_round' AND v_session.status = 'ANSWERING' THEN
    v_q := v_questions -> v_session.current_question_index;
    v_opt_len := COALESCE(jsonb_array_length(v_q -> 'options'), 0);
    v_opt_counts := '[]'::jsonb;
    FOR v_i IN 0 .. GREATEST(-1, v_opt_len - 1) LOOP
      SELECT COUNT(*) INTO v_cnt
      FROM public.live_answers
      WHERE session_id = p_session_id
        AND question_index = v_session.current_question_index
        AND submitted_option_index = v_i;
      v_opt_counts := v_opt_counts || to_jsonb(v_cnt);
    END LOOP;

    SELECT COUNT(*) INTO v_total_answers
    FROM public.live_answers
    WHERE session_id = p_session_id AND question_index = v_session.current_question_index;

    SELECT COUNT(*) INTO v_total_players
    FROM public.live_players
    WHERE session_id = p_session_id AND NOT is_kicked;

    -- Reset streak for players who missed answering this round
    UPDATE public.live_players p
    SET streak = 0
    WHERE p.session_id = p_session_id
      AND NOT p.is_kicked
      AND NOT EXISTS (
        SELECT 1 FROM public.live_answers a
        WHERE a.session_id = p_session_id
          AND a.player_id = p.id
          AND a.question_index = v_session.current_question_index
      );

    UPDATE public.live_sessions
    SET
      status = 'ROUND_RESULT',
      phase_started_at = now(),
      phase_deadline_at = NULL,
      last_round_reveal = jsonb_build_object(
        'questionIndex', v_session.current_question_index,
        'vocabItemId', v_q ->> 'vocabItemId',
        'term', v_q ->> 'term',
        'translation', v_q ->> 'translation',
        'exampleSentence', COALESCE(v_q ->> 'exampleSentence', ''),
        'correctIndex', v_q -> 'correctIndex',
        'correctText', v_q ->> 'correctText',
        'optionCounts', v_opt_counts,
        'totalAnswers', v_total_answers,
        'totalPlayers', v_total_players
      ),
      updated_at = now()
    WHERE id = p_session_id
    RETURNING * INTO v_session;
    RETURN v_session;
  END IF;

  IF p_action = 'next_question' AND v_session.status = 'ROUND_RESULT' THEN
    v_next_idx := v_session.current_question_index + 1;
    IF v_next_idx >= v_session.total_questions THEN
      UPDATE public.live_sessions
      SET
        status = 'PODIUM',
        phase_started_at = now(),
        phase_deadline_at = NULL,
        updated_at = now()
      WHERE id = p_session_id
      RETURNING * INTO v_session;
      RETURN v_session;
    END IF;

    v_q := v_questions -> v_next_idx;
    v_public_prompt := v_q - 'correctIndex' - 'correctText';
    UPDATE public.live_sessions
    SET
      status = 'QUESTION_INTRO',
      current_question_index = v_next_idx,
      phase_started_at = now(),
      phase_deadline_at = now() + make_interval(secs => v_intro_sec),
      current_prompt_public = v_public_prompt,
      last_round_reveal = NULL,
      updated_at = now()
    WHERE id = p_session_id
    RETURNING * INTO v_session;
    RETURN v_session;
  END IF;

  IF p_action = 'close' THEN
    UPDATE public.live_sessions
    SET
      status = 'CLOSED',
      phase_deadline_at = NULL,
      updated_at = now()
    WHERE id = p_session_id
    RETURNING * INTO v_session;
    RETURN v_session;
  END IF;

  RETURN v_session;
END;
$$;

-- RPC 4: Host Kick Player
CREATE OR REPLACE FUNCTION public.host_kick_live_player(
  p_session_id uuid,
  p_player_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.live_sessions;
BEGIN
  SELECT * INTO v_session FROM public.live_sessions WHERE id = p_session_id;
  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Live session not found.';
  END IF;

  IF auth.uid() IS NULL OR (v_session.host_user_id <> auth.uid() AND NOT public.is_owner()) THEN
    RAISE EXCEPTION 'Forbidden: Only the room host or admin can kick players.';
  END IF;

  UPDATE public.live_players
  SET is_kicked = true, is_connected = false
  WHERE id = p_player_id AND session_id = p_session_id;
END;
$$;

-- RPC 5: Trusted Answer Submission (server checks token, active round, deadline, duplicate guard, and scoring)
CREATE OR REPLACE FUNCTION public.submit_live_answer(
  p_session_id uuid,
  p_player_id uuid,
  p_player_token text,
  p_question_index integer,
  p_option_index integer DEFAULT NULL,
  p_text text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_session public.live_sessions;
  v_player public.live_players;
  v_questions jsonb;
  v_q jsonb;
  v_token_hash text := encode(digest(COALESCE(p_player_token, ''), 'sha256'), 'hex');
  v_q_type text;
  v_correct_idx integer;
  v_correct_text text;
  v_is_correct boolean := false;
  v_duration_ms numeric;
  v_elapsed_ms integer;
  v_remaining_ms integer;
  v_speed_ratio numeric;
  v_next_streak integer;
  v_streak_bonus integer;
  v_points integer := 0;
  v_answer public.live_answers;
BEGIN
  SELECT * INTO v_session FROM public.live_sessions WHERE id = p_session_id;
  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Live session not found.';
  END IF;

  IF v_session.status <> 'ANSWERING' OR v_session.current_question_index <> p_question_index THEN
    RAISE EXCEPTION 'Round is not currently accepting answers.';
  END IF;

  IF v_session.phase_deadline_at IS NOT NULL AND now() > v_session.phase_deadline_at + interval '1.5 seconds' THEN
    RAISE EXCEPTION 'Round timer has expired.';
  END IF;

  SELECT * INTO v_player
  FROM public.live_players
  WHERE id = p_player_id AND session_id = p_session_id AND player_token_hash = v_token_hash;

  IF v_player.id IS NULL OR v_player.is_kicked THEN
    RAISE EXCEPTION 'Unauthorized or removed player.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.live_answers
    WHERE session_id = p_session_id AND player_id = p_player_id AND question_index = p_question_index
  ) THEN
    RAISE EXCEPTION 'Answer already submitted for this round.';
  END IF;

  SELECT questions_json INTO v_questions
  FROM public.live_session_questions
  WHERE session_id = p_session_id;

  v_q := v_questions -> p_question_index;
  v_q_type := v_q ->> 'type';
  v_correct_idx := (v_q ->> 'correctIndex')::integer;
  v_correct_text := COALESCE(v_q ->> 'correctText', '');

  IF v_q_type = 'quick_type' THEN
    v_is_correct := public.normalize_live_answer(p_text, true) <> ''
      AND public.normalize_live_answer(p_text, true) = public.normalize_live_answer(v_correct_text, true);
  ELSE
    v_is_correct := p_option_index IS NOT NULL AND v_correct_idx IS NOT NULL AND p_option_index = v_correct_idx;
  END IF;

  v_duration_ms := GREATEST(1000, COALESCE((v_session.settings ->> 'timerSeconds')::numeric, 15) * 1000);
  v_elapsed_ms := GREATEST(0, LEAST(v_duration_ms::integer, (EXTRACT(EPOCH FROM (now() - v_session.phase_started_at)) * 1000)::integer));
  v_remaining_ms := GREATEST(0, v_duration_ms::integer - v_elapsed_ms);

  IF v_is_correct THEN
    v_speed_ratio := LEAST(1, GREATEST(0, v_remaining_ms::numeric / v_duration_ms));
    v_next_streak := v_player.streak + 1;
    v_streak_bonus := LEAST(5, GREATEST(0, v_next_streak - 1)) * 100;
    v_points := ROUND(500 + 500 * v_speed_ratio)::integer + v_streak_bonus;
  ELSE
    v_next_streak := 0;
    v_points := 0;
  END IF;

  INSERT INTO public.live_answers (
    session_id,
    player_id,
    question_index,
    vocab_item_id,
    submitted_option_index,
    submitted_text,
    is_correct,
    points_awarded,
    response_ms
  ) VALUES (
    p_session_id,
    p_player_id,
    p_question_index,
    v_q ->> 'vocabItemId',
    p_option_index,
    left(COALESCE(p_text, ''), 160),
    v_is_correct,
    v_points,
    v_elapsed_ms
  )
  RETURNING * INTO v_answer;

  UPDATE public.live_players
  SET
    score = score + v_points,
    streak = v_next_streak,
    best_streak = GREATEST(best_streak, v_next_streak),
    correct_count = correct_count + CASE WHEN v_is_correct THEN 1 ELSE 0 END,
    answered_count = answered_count + 1,
    total_response_ms = total_response_ms + v_elapsed_ms,
    last_seen_at = now()
  WHERE id = p_player_id
  RETURNING * INTO v_player;

  RETURN jsonb_build_object(
    'answer', to_jsonb(v_answer),
    'player', to_jsonb(v_player)
  );
END;
$$;

-- RPC 6: Player Leave / Disconnect Marker
CREATE OR REPLACE FUNCTION public.leave_live_session(
  p_session_id uuid,
  p_player_id uuid,
  p_player_token text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_token_hash text := encode(digest(COALESCE(p_player_token, ''), 'sha256'), 'hex');
BEGIN
  UPDATE public.live_players
  SET is_connected = false, last_seen_at = now()
  WHERE id = p_player_id
    AND session_id = p_session_id
    AND player_token_hash = v_token_hash;
END;
$$;

REVOKE ALL ON FUNCTION public.create_live_session(uuid, uuid, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_live_session(uuid, uuid, jsonb, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.join_live_session(text, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_live_session(text, text, uuid, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.host_advance_live_session(uuid, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.host_advance_live_session(uuid, text, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.host_kick_live_player(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.host_kick_live_player(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_live_answer(uuid, uuid, text, integer, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_live_answer(uuid, uuid, text, integer, integer, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.leave_live_session(uuid, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.leave_live_session(uuid, uuid, text) TO anon, authenticated;

COMMIT;

-- Enable Supabase Realtime idempotently
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.live_sessions;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.live_players;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.live_answers;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
