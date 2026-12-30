-- FindBack SL - Supabase (PostgreSQL) Schema
-- Paste and run this script in your Supabase Dashboard -> SQL Editor.
-- All tables enable Row Level Security (RLS) so client anon keys cannot
-- read sensitive NIC records or alter audit logs. Connect from your
-- backend server using the Supabase PostgreSQL credentials or service_role key.

-- 1. Users
CREATE TABLE IF NOT EXISTS public.users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB
);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);

-- 2. Lost NIC Reports
CREATE TABLE IF NOT EXISTS public.lost_reports (
  id TEXT PRIMARY KEY,
  reference_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  full_name TEXT NOT NULL,
  nic_number TEXT NOT NULL,
  district TEXT NOT NULL,
  status TEXT NOT NULL,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lost_reports_user_id ON public.lost_reports (user_id);
CREATE INDEX IF NOT EXISTS idx_lost_reports_district ON public.lost_reports (district);
CREATE INDEX IF NOT EXISTS idx_lost_reports_status ON public.lost_reports (status);
CREATE INDEX IF NOT EXISTS idx_lost_reports_nic ON public.lost_reports (nic_number);
CREATE INDEX IF NOT EXISTS idx_lost_reports_created_at ON public.lost_reports (created_at DESC);

-- 3. Found NIC Reports
CREATE TABLE IF NOT EXISTS public.found_reports (
  id TEXT PRIMARY KEY,
  reference_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  district TEXT NOT NULL,
  status TEXT NOT NULL,
  ocr_status TEXT NOT NULL DEFAULT 'OCR Pending',
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_found_reports_user_id ON public.found_reports (user_id);
CREATE INDEX IF NOT EXISTS idx_found_reports_district ON public.found_reports (district);
CREATE INDEX IF NOT EXISTS idx_found_reports_status ON public.found_reports (status);
CREATE INDEX IF NOT EXISTS idx_found_reports_created_at ON public.found_reports (created_at DESC);

-- 4. Potential Matches
CREATE TABLE IF NOT EXISTS public.potential_matches (
  id TEXT PRIMARY KEY,
  reference_number TEXT NOT NULL UNIQUE,
  lost_report_id TEXT NOT NULL,
  found_report_id TEXT NOT NULL,
  confidence TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_matches_lost_id ON public.potential_matches (lost_report_id);
CREATE INDEX IF NOT EXISTS idx_matches_found_id ON public.potential_matches (found_report_id);
CREATE INDEX IF NOT EXISTS idx_matches_status ON public.potential_matches (status);

-- 5. Recovery Claims
CREATE TABLE IF NOT EXISTS public.claims (
  id TEXT PRIMARY KEY,
  reference_number TEXT NOT NULL UNIQUE,
  lost_report_id TEXT NOT NULL DEFAULT '',
  found_report_id TEXT,
  owner_user_id TEXT NOT NULL,
  status TEXT NOT NULL,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_claims_owner_id ON public.claims (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_claims_lost_id ON public.claims (lost_report_id);
CREATE INDEX IF NOT EXISTS idx_claims_found_id ON public.claims (found_report_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON public.claims (status);
CREATE INDEX IF NOT EXISTS idx_claims_created_at ON public.claims (created_at DESC);

-- 6. Admin Notifications
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_ref TEXT,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_read ON public.admin_notifications (read);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_created_at ON public.admin_notifications (created_at DESC);

-- 7. Audit Logs (Append-only for accountability)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_ref TEXT,
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs (actor_id);

-- Enforce immutable audit logs (block UPDATE / DELETE even in SQL)
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are append-only and cannot be modified or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 8. Application State & Metadata (settings, handover locations, OCR/doc metadata, etc.)
CREATE TABLE IF NOT EXISTS public.app_state (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Security: Enable Row Level Security on all tables
-- With RLS enabled and no public anon policies, all sensitive NIC records
-- remain locked down; server-side backend connections handle authorized access.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lost_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.found_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.potential_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;
