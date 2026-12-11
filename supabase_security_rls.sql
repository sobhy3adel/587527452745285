-- ============================================================================
-- PPT Exam Generator Studio: Full Database Security Lockdown (RLS)
-- Protects question banks, license keys, custom questions & logs from direct
-- browser scraping via the Supabase public REST API.
--
-- After running this SQL in Supabase SQL Editor, ONLY your backend server
-- (with SUPABASE_KEY = Secret / Service Role key) or your Supabase Edge Function
-- (exam-gateway) can access these tables. Browser requests using anon/publishable
-- keys are blocked completely.
-- ============================================================================

-- 1) Lock down unified tables
ALTER TABLE IF EXISTS public.question_banks ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS public.teachers ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.question_banks FROM anon, authenticated;
REVOKE ALL ON TABLE public.teachers FROM anon, authenticated;

-- 2) Lock down legacy grade tables (g4..g10) safely if they exist
DO $$
DECLARE
  g TEXT;
  tbl TEXT;
  grades TEXT[] := ARRAY['g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10'];
  suffixes TEXT[] := ARRAY['license', 'question_bank', 'custom_questions', 'exam_history', 'user_activities'];
  suf TEXT;
BEGIN
  FOREACH g IN ARRAY grades LOOP
    FOREACH suf IN ARRAY suffixes LOOP
      tbl := g || suf;
      IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = tbl
      ) THEN
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated;', tbl);
      END IF;
    END LOOP;
  END LOOP;
END $$;

-- Verification: lists all public tables and confirms RLS (rowsecurity = true)
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
