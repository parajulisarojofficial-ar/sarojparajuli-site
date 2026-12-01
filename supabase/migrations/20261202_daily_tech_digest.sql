-- ==============================================================================
-- sarojparajuli.com.np — Migration 20261202: Autonomous Daily Tech & AI Digest
-- 1. Non-breaking extensions to public.blogs (post_kind, read_time, tags, sources, digest_date)
-- 2. Partial unique & composite indexes for fast paginated listing & idempotency
-- 3. Dedicated public.digest_settings & public.digest_runs tables (strict RLS)
-- ==============================================================================

-- 1. Extend public.blogs with metadata for autonomous daily briefings & fast listing
ALTER TABLE public.blogs
  ADD COLUMN IF NOT EXISTS post_kind TEXT NOT NULL DEFAULT 'article',
  ADD COLUMN IF NOT EXISTS read_time TEXT,
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS digest_date DATE,
  ADD COLUMN IF NOT EXISTS is_automated BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS editorial_meta JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Constrain post_kind cleanly (idempotent check)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_blogs_post_kind'
      AND conrelid = 'public.blogs'::regclass
  ) THEN
    ALTER TABLE public.blogs
      ADD CONSTRAINT chk_blogs_post_kind
      CHECK (post_kind IN ('article', 'daily_digest'));
  END IF;
END $$;

-- Backfill read_time for existing published rows where missing
UPDATE public.blogs
SET read_time = CASE slug
  WHEN 'nepal-vs-india-a-cricket-diagnostic-report' THEN '14 min read'
  WHEN 'history-of-gta-evolution-gta6-launch-analysis' THEN '11 min read'
  WHEN 'optogenetics-retinitis-pigmentosa' THEN '12 min read'
  WHEN 'how-to-claim-free-com-np-domain-nepal' THEN '4 min read'
  ELSE GREATEST(1, ROUND(COALESCE(array_length(regexp_split_to_array(trim(content), '\s+'), 1), 300) / 220.0))::int || ' min read'
END
WHERE read_time IS NULL OR trim(read_time) = '';

-- Strict idempotency: at most one daily digest per Nepal calendar date
CREATE UNIQUE INDEX IF NOT EXISTS idx_blogs_digest_date_unique
  ON public.blogs (digest_date)
  WHERE digest_date IS NOT NULL;

-- Partial composite indexes for fast public listing & filtering at 1,000+ posts
CREATE INDEX IF NOT EXISTS idx_blogs_public_section_created
  ON public.blogs (preferred_section, created_at DESC)
  WHERE is_published = true;

CREATE INDEX IF NOT EXISTS idx_blogs_public_kind_digest
  ON public.blogs (post_kind, digest_date DESC, created_at DESC)
  WHERE is_published = true;

-- 2. Dedicated Automation Settings Table (singleton 'main', service_role only)
CREATE TABLE IF NOT EXISTS public.digest_settings (
  id TEXT PRIMARY KEY DEFAULT 'main',
  enabled BOOLEAN NOT NULL DEFAULT true,
  auto_publish BOOLEAN NOT NULL DEFAULT false,
  schedule_timezone TEXT NOT NULL DEFAULT 'Asia/Kathmandu',
  publish_hour_npt SMALLINT NOT NULL DEFAULT 23 CHECK (publish_hour_npt >= 0 AND publish_hour_npt <= 23),
  min_stories SMALLINT NOT NULL DEFAULT 8 CHECK (min_stories >= 5 AND min_stories <= 10),
  notify_email TEXT DEFAULT 'contact@sarojparajuli.com.np',
  notify_on_success BOOLEAN NOT NULL DEFAULT true,
  notify_on_failure BOOLEAN NOT NULL DEFAULT true,
  excluded_keywords TEXT[] NOT NULL DEFAULT ARRAY[
    'memecoin',
    'dogecoin price',
    'shiba inu',
    'crypto airdrop',
    'sportsbook',
    'online casino',
    'sponsored post'
  ],
  priority_topics TEXT[] NOT NULL DEFAULT ARRAY[
    'Artificial Intelligence & Frontier Models',
    'AI Agents & Developer Tools',
    'Semiconductors & Computing Hardware',
    'Robotics & Autonomous Systems',
    'Biotech, Energy & Deep Tech',
    'Cybersecurity & Cloud Infrastructure',
    'Tech Policy & Big Tech Strategy',
    'South Asia & Nepal Tech Ecosystem'
  ],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.digest_settings (id)
VALUES ('main')
ON CONFLICT (id) DO NOTHING;

-- 3. Autonomous Run Audit Log Table (service_role only)
CREATE TABLE IF NOT EXISTS public.digest_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_date DATE NOT NULL,
  trigger_source TEXT NOT NULL DEFAULT 'github_actions'
    CHECK (trigger_source IN ('github_actions', 'manual_cli', 'admin_panel', 'vercel_schedule')),
  status TEXT NOT NULL
    CHECK (status IN ('running', 'published', 'draft_saved', 'skipped', 'failed')),
  items_ingested INTEGER NOT NULL DEFAULT 0 CHECK (items_ingested >= 0),
  items_after_dedup INTEGER NOT NULL DEFAULT 0 CHECK (items_after_dedup >= 0),
  items_selected INTEGER NOT NULL DEFAULT 0 CHECK (items_selected >= 0),
  model_used TEXT,
  tokens_input INTEGER NOT NULL DEFAULT 0 CHECK (tokens_input >= 0),
  tokens_output INTEGER NOT NULL DEFAULT 0 CHECK (tokens_output >= 0),
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  verification_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  blog_id UUID REFERENCES public.blogs(id) ON DELETE SET NULL,
  blog_slug TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_digest_runs_created
  ON public.digest_runs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_digest_runs_date_status
  ON public.digest_runs (run_date DESC, status);

CREATE INDEX IF NOT EXISTS idx_digest_runs_blog_id
  ON public.digest_runs (blog_id)
  WHERE blog_id IS NOT NULL;

-- 4. Strict Row Level Security: NO public/anon access to digest_settings or digest_runs
-- All admin & pipeline mutations authenticate with SUPABASE_SERVICE_ROLE_KEY (bypasses RLS)
ALTER TABLE public.digest_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digest_runs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.digest_settings FROM anon, authenticated;
REVOKE ALL ON TABLE public.digest_runs FROM anon, authenticated;
