-- ==============================================================================
-- sarojparajuli.com.np — Super Typist Tutor Schema & Security Hardening
-- Tables: typing_users, typing_verification_codes, typing_sessions,
--         typing_progress, typing_rate_limits
-- Security: RLS enabled + ALL privileges revoked from PUBLIC/anon/authenticated.
--           Only serverless backend APIs via service_role may read/write.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Registered Typing Tutor Users
CREATE TABLE IF NOT EXISTS public.typing_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (
    length(email) >= 5
    AND length(email) <= 254
    AND email = lower(trim(email))
  ),
  display_name text NOT NULL CHECK (
    length(trim(display_name)) >= 1
    AND length(trim(display_name)) <= 80
  ),
  password_hash text NOT NULL CHECK (length(password_hash) >= 60),
  is_verified boolean NOT NULL DEFAULT false,
  preferences jsonb NOT NULL DEFAULT '{"soundMode":"soft","strictMode":true,"showKeyboard":true,"showFingerHints":true}'::jsonb,
  key_stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  total_minutes integer NOT NULL DEFAULT 0 CHECK (total_minutes >= 0),
  streak_days integer NOT NULL DEFAULT 0 CHECK (streak_days >= 0),
  last_practice_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

-- 2. Hashed 6-Digit Email Verification & Password Reset Codes
CREATE TABLE IF NOT EXISTS public.typing_verification_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(trim(email))),
  purpose text NOT NULL CHECK (purpose IN ('signup', 'reset')),
  code_hash text NOT NULL CHECK (length(code_hash) = 64),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 10),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_typing_verification_email_purpose
  ON public.typing_verification_codes (email, purpose, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_typing_verification_expires
  ON public.typing_verification_codes (expires_at);

-- 3. Server-Side Revocable Sessions (Token Stored Only as SHA-256 Hash)
CREATE TABLE IF NOT EXISTS public.typing_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.typing_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  user_agent text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_typing_sessions_user
  ON public.typing_sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_typing_sessions_expires
  ON public.typing_sessions (expires_at);

-- 4. Per-Day Curriculum Progress (5 Weeks x 6 Days = 30 Lessons)
CREATE TABLE IF NOT EXISTS public.typing_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.typing_users(id) ON DELETE CASCADE,
  day_key text NOT NULL CHECK (day_key ~ '^W[1-5]-D[1-6]$'),
  week_num smallint NOT NULL CHECK (week_num BETWEEN 1 AND 5),
  day_num smallint NOT NULL CHECK (day_num BETWEEN 1 AND 6),
  best_wpm integer NOT NULL DEFAULT 0 CHECK (best_wpm BETWEEN 0 AND 300),
  best_accuracy smallint NOT NULL DEFAULT 0 CHECK (best_accuracy BETWEEN 0 AND 100),
  last_wpm integer NOT NULL DEFAULT 0 CHECK (last_wpm BETWEEN 0 AND 300),
  last_accuracy smallint NOT NULL DEFAULT 0 CHECK (last_accuracy BETWEEN 0 AND 100),
  mistakes integer NOT NULL DEFAULT 0 CHECK (mistakes >= 0 AND mistakes <= 10000),
  minutes_practiced integer NOT NULL DEFAULT 0 CHECK (minutes_practiced >= 0 AND minutes_practiced <= 10000),
  stars smallint NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 5),
  habits jsonb NOT NULL DEFAULT '{"eyes":false,"home":false,"steady":false}'::jsonb,
  stations_completed jsonb NOT NULL DEFAULT '[]'::jsonb,
  attempts_count integer NOT NULL DEFAULT 1 CHECK (attempts_count >= 1),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, day_key)
);

CREATE INDEX IF NOT EXISTS idx_typing_progress_user_week_day
  ON public.typing_progress (user_id, week_num, day_num);

-- 5. Distributed Rate-Limit Buckets (Safe Across Serverless Cold Starts)
CREATE TABLE IF NOT EXISTS public.typing_rate_limits (
  bucket_key text PRIMARY KEY,
  hits integer NOT NULL DEFAULT 1 CHECK (hits >= 0),
  reset_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_typing_rate_limits_reset
  ON public.typing_rate_limits (reset_at);

-- 6. Atomic Rate-Limit Check RPC (Callable ONLY by service_role)
CREATE OR REPLACE FUNCTION public.typing_check_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
RETURNS TABLE(allowed boolean, remaining integer, retry_after integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_hits integer;
  v_reset timestamptz;
BEGIN
  -- Opportunistic cleanup of stale buckets
  DELETE FROM public.typing_rate_limits WHERE reset_at < v_now - interval '1 hour';

  INSERT INTO public.typing_rate_limits (bucket_key, hits, reset_at)
  VALUES (p_bucket, 1, v_now + make_interval(secs => p_window_seconds))
  ON CONFLICT (bucket_key) DO UPDATE SET
    hits = CASE
      WHEN public.typing_rate_limits.reset_at <= v_now THEN 1
      ELSE public.typing_rate_limits.hits + 1
    END,
    reset_at = CASE
      WHEN public.typing_rate_limits.reset_at <= v_now THEN v_now + make_interval(secs => p_window_seconds)
      ELSE public.typing_rate_limits.reset_at
    END
  RETURNING public.typing_rate_limits.hits, public.typing_rate_limits.reset_at
  INTO v_hits, v_reset;

  allowed := (v_hits <= p_limit);
  remaining := GREATEST(0, p_limit - v_hits);
  retry_after := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_reset - v_now)))::integer);
  RETURN NEXT;
END;
$$;

-- 7. Strict RLS & Privilege Lockdown (Zero Public / Anon Access)
ALTER TABLE public.typing_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.typing_verification_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.typing_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.typing_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.typing_rate_limits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.typing_users FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.typing_verification_codes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.typing_sessions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.typing_progress FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.typing_rate_limits FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE public.typing_users TO service_role;
GRANT ALL ON TABLE public.typing_verification_codes TO service_role;
GRANT ALL ON TABLE public.typing_sessions TO service_role;
GRANT ALL ON TABLE public.typing_progress TO service_role;
GRANT ALL ON TABLE public.typing_rate_limits TO service_role;

REVOKE ALL ON FUNCTION public.typing_check_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.typing_check_rate_limit(text, integer, integer) TO service_role;
