-- ============================================================================
-- AI-Powered HR Recruitment Automation — Production PostgreSQL Schema
-- Zero dummy data. Enforce uniqueness, referential integrity, and auditability.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'General',
  description TEXT NOT NULL,
  responsibilities TEXT NOT NULL DEFAULT '',
  must_have_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  nice_to_have_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  qualifications TEXT NOT NULL DEFAULT '',
  experience_min NUMERIC(4,1) NOT NULL DEFAULT 0,
  experience_max NUMERIC(4,1) NOT NULL DEFAULT 5,
  location TEXT NOT NULL,
  work_mode TEXT NOT NULL DEFAULT 'Onsite' CHECK (work_mode IN ('Onsite', 'Hybrid', 'Remote')),
  employment_type TEXT NOT NULL DEFAULT 'Full-time' CHECK (employment_type IN ('Full-time', 'Part-time', 'Contract', 'Internship')),
  salary_min NUMERIC(12,2),
  salary_max NUMERIC(12,2),
  salary_currency TEXT NOT NULL DEFAULT 'INR',
  keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  source_portal TEXT NOT NULL DEFAULT 'Indeed',
  indeed_url TEXT NOT NULL DEFAULT '',
  indeed_ref_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Approved', 'Live', 'Paused', 'Closed')),
  posted_at TIMESTAMPTZ,
  owner TEXT NOT NULL DEFAULT 'HR Team',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT UNIQUE,
  phone_raw TEXT,
  phone_e164 TEXT UNIQUE,
  location TEXT NOT NULL DEFAULT '',
  experience_years NUMERIC(4,1),
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  education TEXT NOT NULL DEFAULT '',
  consent_status TEXT NOT NULL DEFAULT 'Pending' CHECK (consent_status IN ('Pending', 'Granted', 'Revoked')),
  consent_note TEXT NOT NULL DEFAULT '',
  consent_at TIMESTAMPTZ,
  do_not_call BOOLEAN NOT NULL DEFAULT false,
  opt_out_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  candidate_id UUID NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'Indeed',
  resume_filename TEXT,
  resume_path TEXT,
  resume_text TEXT,
  parsed_json JSONB,
  category TEXT NOT NULL DEFAULT 'Unreviewed' CHECK (category IN (
    'Unreviewed', 'Relevant/Suitable', 'Partially Relevant',
    'Not Relevant', 'Experienced', 'Fresher', 'Incomplete Profile'
  )),
  category_reason TEXT NOT NULL DEFAULT '',
  shortlist_status TEXT NOT NULL DEFAULT 'Pending' CHECK (shortlist_status IN (
    'Pending', 'Shortlisted', 'On Hold', 'Not Shortlisted'
  )),
  shortlist_priority TEXT CHECK (shortlist_priority IS NULL OR shortlist_priority IN ('High', 'Medium', 'Low')),
  screening_remarks TEXT NOT NULL DEFAULT '',
  expected_salary TEXT NOT NULL DEFAULT '',
  availability TEXT NOT NULL DEFAULT '',
  application_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id, candidate_id)
);

CREATE TABLE IF NOT EXISTS ai_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  score_total INTEGER NOT NULL CHECK (score_total >= 0 AND score_total <= 100),
  breakdown_json JSONB NOT NULL,
  strengths_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  missing_skills_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_quotes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendation TEXT NOT NULL CHECK (recommendation IN ('Shortlist', 'Hold', 'Reject', 'Manual Review')),
  model_version TEXT NOT NULL,
  pii_redacted BOOLEAN NOT NULL DEFAULT true,
  scored_by TEXT NOT NULL CHECK (scored_by IN ('grok-api', 'local-rubric')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  candidate_id UUID NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  provider_call_sid TEXT UNIQUE,
  provider TEXT NOT NULL CHECK (provider IN ('twilio-elevenlabs', 'dry-run', 'compliance-gate')),
  is_test BOOLEAN NOT NULL DEFAULT true,
  phone_masked TEXT NOT NULL,
  attempt_no INTEGER NOT NULL DEFAULT 1,
  consent_verified BOOLEAN NOT NULL DEFAULT false,
  outcome TEXT NOT NULL CHECK (outcome IN (
    'Blocked', 'Initiated', 'Answered', 'No Answer', 'Busy',
    'Invalid Number', 'Callback Requested', 'Interested',
    'Not Interested', 'Opted Out', 'Failed'
  )),
  blocked_reason TEXT,
  opt_out_flag BOOLEAN NOT NULL DEFAULT false,
  human_callback_flag BOOLEAN NOT NULL DEFAULT false,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  transcript TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  recording_url TEXT,
  next_action TEXT NOT NULL DEFAULT '',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS interviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  candidate_id UUID NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  mode TEXT NOT NULL CHECK (mode IN ('Video', 'In-person', 'Phone')),
  venue_or_link TEXT NOT NULL,
  interviewer TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Confirmation Pending' CHECK (status IN (
    'Scheduled', 'Confirmation Pending', 'Rescheduled', 'No Response', 'Declined', 'Completed'
  )),
  confirmation_sent BOOLEAN NOT NULL DEFAULT false,
  acknowledged_at TIMESTAMPTZ,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor TEXT NOT NULL DEFAULT 'hr-admin',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_id);
CREATE INDEX IF NOT EXISTS idx_applications_category ON applications(category);
CREATE INDEX IF NOT EXISTS idx_applications_shortlist ON applications(shortlist_status);
CREATE INDEX IF NOT EXISTS idx_call_logs_candidate_id ON call_logs(candidate_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_started_at ON call_logs(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_interviews_scheduled_at ON interviews(scheduled_at ASC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
