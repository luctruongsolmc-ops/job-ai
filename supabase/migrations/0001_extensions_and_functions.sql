-- ============================================================================
-- MIGRATION 0001: EXTENSIONS & CORE UTILITY FUNCTIONS
-- JOBINTEL AI — PostgreSQL 17 Schema Foundation
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Automatically update updated_at timestamp on row modification
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
