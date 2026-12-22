import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  AiScoreRecord,
  ApplicationRecord,
  AuditLogRecord,
  CallLogRecord,
  CandidateRecord,
  DashboardMetrics,
  InterviewRecord,
  JobRecord,
  ParsedResume,
  ScoreBreakdown,
} from "../types";

// Load Node 24 built-in node:sqlite dynamically so bundlers stay clean
type SqliteStatement = {
  run: (...params: unknown[]) => { changes: number };
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Array<Record<string, unknown>>;
};

type SqliteDb = {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
};

let dbInstance: SqliteDb | null = null;

function getDb(): SqliteDb {
  if (dbInstance) return dbInstance;

  const dbPath = path.resolve(
    process.cwd(),
    process.env.SQLITE_PATH || "./data/recruitment.db"
  );
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const sqlite = require("node:sqlite") as { DatabaseSync: new (p: string) => SqliteDb };
  const db = new sqlite.DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  initSchema(db);
  dbInstance = db;
  return db;
}

function initSchema(db: SqliteDb) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      job_code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'General',
      description TEXT NOT NULL,
      responsibilities TEXT NOT NULL DEFAULT '',
      must_have_skills TEXT NOT NULL DEFAULT '[]',
      nice_to_have_skills TEXT NOT NULL DEFAULT '[]',
      qualifications TEXT NOT NULL DEFAULT '',
      experience_min REAL NOT NULL DEFAULT 0,
      experience_max REAL NOT NULL DEFAULT 5,
      location TEXT NOT NULL,
      work_mode TEXT NOT NULL DEFAULT 'Onsite',
      employment_type TEXT NOT NULL DEFAULT 'Full-time',
      salary_min REAL,
      salary_max REAL,
      salary_currency TEXT NOT NULL DEFAULT 'INR',
      keywords TEXT NOT NULL DEFAULT '[]',
      source_portal TEXT NOT NULL DEFAULT 'Indeed',
      indeed_url TEXT NOT NULL DEFAULT '',
      indeed_ref_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Draft',
      posted_at TEXT,
      owner TEXT NOT NULL DEFAULT 'HR Team',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS candidates (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone_raw TEXT,
      phone_e164 TEXT UNIQUE,
      location TEXT NOT NULL DEFAULT '',
      experience_years REAL,
      skills TEXT NOT NULL DEFAULT '[]',
      education TEXT NOT NULL DEFAULT '',
      consent_status TEXT NOT NULL DEFAULT 'Pending',
      consent_note TEXT NOT NULL DEFAULT '',
      consent_at TEXT,
      do_not_call INTEGER NOT NULL DEFAULT 0,
      opt_out_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      source TEXT NOT NULL DEFAULT 'Indeed',
      resume_filename TEXT,
      resume_path TEXT,
      resume_text TEXT,
      parsed_json TEXT,
      category TEXT NOT NULL DEFAULT 'Unreviewed',
      category_reason TEXT NOT NULL DEFAULT '',
      shortlist_status TEXT NOT NULL DEFAULT 'Pending',
      shortlist_priority TEXT,
      screening_remarks TEXT NOT NULL DEFAULT '',
      expected_salary TEXT NOT NULL DEFAULT '',
      availability TEXT NOT NULL DEFAULT '',
      application_date TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (job_id, candidate_id)
    );

    CREATE TABLE IF NOT EXISTS ai_scores (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      score_total INTEGER NOT NULL CHECK (score_total >= 0 AND score_total <= 100),
      breakdown_json TEXT NOT NULL,
      strengths_json TEXT NOT NULL DEFAULT '[]',
      missing_skills_json TEXT NOT NULL DEFAULT '[]',
      evidence_quotes_json TEXT NOT NULL DEFAULT '[]',
      recommendation TEXT NOT NULL,
      model_version TEXT NOT NULL,
      pii_redacted INTEGER NOT NULL DEFAULT 1,
      scored_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS call_logs (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      provider_call_sid TEXT UNIQUE,
      provider TEXT NOT NULL,
      is_test INTEGER NOT NULL DEFAULT 1,
      phone_masked TEXT NOT NULL,
      attempt_no INTEGER NOT NULL DEFAULT 1,
      consent_verified INTEGER NOT NULL DEFAULT 0,
      outcome TEXT NOT NULL,
      blocked_reason TEXT,
      opt_out_flag INTEGER NOT NULL DEFAULT 0,
      human_callback_flag INTEGER NOT NULL DEFAULT 0,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      transcript TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      recording_url TEXT,
      next_action TEXT NOT NULL DEFAULT '',
      started_at TEXT NOT NULL,
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS interviews (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      candidate_id TEXT NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
      scheduled_at TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      mode TEXT NOT NULL,
      venue_or_link TEXT NOT NULL,
      interviewer TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Confirmation Pending',
      confirmation_sent INTEGER NOT NULL DEFAULT 0,
      acknowledged_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL DEFAULT 'hr-admin',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
    CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_id);
    CREATE INDEX IF NOT EXISTS idx_applications_category ON applications(category);
    CREATE INDEX IF NOT EXISTS idx_applications_shortlist ON applications(shortlist_status);
    CREATE INDEX IF NOT EXISTS idx_call_logs_candidate_id ON call_logs(candidate_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
  `);
}

function nowIso() {
  return new Date().toISOString();
}

function parseJson<T>(val: unknown, fallback: T): T {
  if (typeof val !== "string" || !val) return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

function mapJob(row: Record<string, unknown>): JobRecord {
  return {
    id: String(row.id),
    jobCode: String(row.job_code),
    title: String(row.title),
    department: String(row.department ?? "General"),
    description: String(row.description),
    responsibilities: String(row.responsibilities ?? ""),
    mustHaveSkills: parseJson<string[]>(row.must_have_skills, []),
    niceToHaveSkills: parseJson<string[]>(row.nice_to_have_skills, []),
    qualifications: String(row.qualifications ?? ""),
    experienceMin: Number(row.experience_min ?? 0),
    experienceMax: Number(row.experience_max ?? 5),
    location: String(row.location),
    workMode: String(row.work_mode) as JobRecord["workMode"],
    employmentType: String(row.employment_type) as JobRecord["employmentType"],
    salaryMin: row.salary_min === null || row.salary_min === undefined ? null : Number(row.salary_min),
    salaryMax: row.salary_max === null || row.salary_max === undefined ? null : Number(row.salary_max),
    salaryCurrency: String(row.salary_currency ?? "INR"),
    keywords: parseJson<string[]>(row.keywords, []),
    sourcePortal: String(row.source_portal ?? "Indeed"),
    indeedUrl: String(row.indeed_url ?? ""),
    indeedRefId: String(row.indeed_ref_id ?? ""),
    status: String(row.status) as JobRecord["status"],
    postedAt: row.posted_at ? String(row.posted_at) : null,
    owner: String(row.owner ?? "HR Team"),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    applicationCount:
      row.application_count !== undefined ? Number(row.application_count) : undefined,
  };
}

function mapCandidate(row: Record<string, unknown>): CandidateRecord {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    email: row.email ? String(row.email) : null,
    phoneRaw: row.phone_raw ? String(row.phone_raw) : null,
    phoneE164: row.phone_e164 ? String(row.phone_e164) : null,
    location: String(row.location ?? ""),
    experienceYears:
      row.experience_years === null || row.experience_years === undefined
        ? null
        : Number(row.experience_years),
    skills: parseJson<string[]>(row.skills, []),
    education: String(row.education ?? ""),
    consentStatus: String(row.consent_status ?? "Pending") as CandidateRecord["consentStatus"],
    consentNote: String(row.consent_note ?? ""),
    consentAt: row.consent_at ? String(row.consent_at) : null,
    doNotCall: Boolean(row.do_not_call),
    optOutAt: row.opt_out_at ? String(row.opt_out_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapScore(row: Record<string, unknown>): AiScoreRecord {
  return {
    id: String(row.id),
    applicationId: String(row.application_id),
    scoreTotal: Number(row.score_total),
    breakdown: parseJson<ScoreBreakdown>(row.breakdown_json, {
      skillsMatch: 0,
      experienceFit: 0,
      educationCerts: 0,
      roleLocationSalaryFit: 0,
      profileCompleteness: 0,
    }),
    strengths: parseJson<string[]>(row.strengths_json, []),
    missingSkills: parseJson<string[]>(row.missing_skills_json, []),
    evidenceQuotes: parseJson<string[]>(row.evidence_quotes_json, []),
    recommendation: String(row.recommendation) as AiScoreRecord["recommendation"],
    modelVersion: String(row.model_version),
    piiRedacted: Boolean(row.pii_redacted),
    scoredBy: String(row.scored_by) as AiScoreRecord["scoredBy"],
    createdAt: String(row.created_at),
  };
}

function mapCallLog(row: Record<string, unknown>): CallLogRecord {
  return {
    id: String(row.id),
    applicationId: String(row.application_id),
    candidateId: String(row.candidate_id),
    providerCallSid: row.provider_call_sid ? String(row.provider_call_sid) : null,
    provider: String(row.provider) as CallLogRecord["provider"],
    isTest: Boolean(row.is_test),
    phoneMasked: String(row.phone_masked),
    attemptNo: Number(row.attempt_no),
    consentVerified: Boolean(row.consent_verified),
    outcome: String(row.outcome) as CallLogRecord["outcome"],
    blockedReason: row.blocked_reason ? String(row.blocked_reason) : null,
    optOutFlag: Boolean(row.opt_out_flag),
    humanCallbackFlag: Boolean(row.human_callback_flag),
    durationSec: Number(row.duration_sec ?? 0),
    transcript: String(row.transcript ?? ""),
    summary: String(row.summary ?? ""),
    recordingUrl: row.recording_url ? String(row.recording_url) : null,
    nextAction: String(row.next_action ?? ""),
    startedAt: String(row.started_at),
    endedAt: row.ended_at ? String(row.ended_at) : null,
    candidateName: row.candidate_name ? String(row.candidate_name) : undefined,
    jobTitle: row.job_title ? String(row.job_title) : undefined,
  };
}

function mapInterview(row: Record<string, unknown>): InterviewRecord {
  return {
    id: String(row.id),
    applicationId: String(row.application_id),
    candidateId: String(row.candidate_id),
    jobId: String(row.job_id),
    scheduledAt: String(row.scheduled_at),
    timezone: String(row.timezone ?? "Asia/Kolkata"),
    mode: String(row.mode) as InterviewRecord["mode"],
    venueOrLink: String(row.venue_or_link),
    interviewer: String(row.interviewer),
    status: String(row.status) as InterviewRecord["status"],
    confirmationSent: Boolean(row.confirmation_sent),
    acknowledgedAt: row.acknowledged_at ? String(row.acknowledged_at) : null,
    notes: String(row.notes ?? ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    candidateName: row.candidate_name ? String(row.candidate_name) : undefined,
    candidateEmail: row.candidate_email ? String(row.candidate_email) : null,
    candidatePhone: row.candidate_phone ? String(row.candidate_phone) : null,
    jobTitle: row.job_title ? String(row.job_title) : undefined,
  };
}

function mapAudit(row: Record<string, unknown>): AuditLogRecord {
  return {
    id: String(row.id),
    actor: String(row.actor),
    action: String(row.action),
    entityType: String(row.entity_type),
    entityId: String(row.entity_id),
    details: String(row.details ?? ""),
    createdAt: String(row.created_at),
  };
}

export const sqliteDb = {
  logAudit(actor: string, action: string, entityType: string, entityId: string, details = "") {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, actor, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), actor, action, entityType, entityId, details, nowIso());
  },

  listAuditLogs(limit = 50): AuditLogRecord[] {
    const db = getDb();
    const rows = db
      .prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?`)
      .all(limit);
    return rows.map(mapAudit);
  },

  // ---------------- JOBS ----------------
  listJobs(): JobRecord[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT j.*, COUNT(a.id) AS application_count
         FROM jobs j
         LEFT JOIN applications a ON a.job_id = j.id
         GROUP BY j.id
         ORDER BY j.created_at DESC`
      )
      .all();
    return rows.map(mapJob);
  },

  getJob(id: string): JobRecord | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT j.*, COUNT(a.id) AS application_count
         FROM jobs j
         LEFT JOIN applications a ON a.job_id = j.id
         WHERE j.id = ?
         GROUP BY j.id`
      )
      .get(id);
    return row ? mapJob(row) : null;
  },

  createJob(input: Omit<JobRecord, "id" | "jobCode" | "createdAt" | "updatedAt">): JobRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM jobs`).get();
    const seq = Number(countRow?.cnt ?? 0) + 1;
    const jobCode = `JOB-${String(seq).padStart(3, "0")}`;
    const ts = nowIso();
    const postedAt = input.status === "Live" ? input.postedAt || ts : input.postedAt || null;

    db.prepare(
      `INSERT INTO jobs (
        id, job_code, title, department, description, responsibilities,
        must_have_skills, nice_to_have_skills, qualifications,
        experience_min, experience_max, location, work_mode, employment_type,
        salary_min, salary_max, salary_currency, keywords, source_portal,
        indeed_url, indeed_ref_id, status, posted_at, owner, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      jobCode,
      input.title,
      input.department,
      input.description,
      input.responsibilities,
      JSON.stringify(input.mustHaveSkills),
      JSON.stringify(input.niceToHaveSkills),
      input.qualifications,
      input.experienceMin,
      input.experienceMax,
      input.location,
      input.workMode,
      input.employmentType,
      input.salaryMin ?? null,
      input.salaryMax ?? null,
      input.salaryCurrency,
      JSON.stringify(input.keywords),
      input.sourcePortal,
      input.indeedUrl,
      input.indeedRefId,
      input.status,
      postedAt,
      input.owner,
      ts,
      ts
    );

    this.logAudit("hr-admin", "job.created", "job", id, `${jobCode}: ${input.title} (${input.status})`);
    return this.getJob(id)!;
  },

  updateJob(id: string, patch: Partial<JobRecord>): JobRecord | null {
    const existing = this.getJob(id);
    if (!existing) return null;
    const db = getDb();
    const nextStatus = patch.status ?? existing.status;
    const nextPostedAt =
      patch.postedAt !== undefined
        ? patch.postedAt
        : nextStatus === "Live" && !existing.postedAt
          ? nowIso()
          : existing.postedAt;

    db.prepare(
      `UPDATE jobs SET
        title = ?, department = ?, description = ?, responsibilities = ?,
        must_have_skills = ?, nice_to_have_skills = ?, qualifications = ?,
        experience_min = ?, experience_max = ?, location = ?, work_mode = ?,
        employment_type = ?, salary_min = ?, salary_max = ?, salary_currency = ?,
        keywords = ?, source_portal = ?, indeed_url = ?, indeed_ref_id = ?,
        status = ?, posted_at = ?, owner = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      patch.title ?? existing.title,
      patch.department ?? existing.department,
      patch.description ?? existing.description,
      patch.responsibilities ?? existing.responsibilities,
      JSON.stringify(patch.mustHaveSkills ?? existing.mustHaveSkills),
      JSON.stringify(patch.niceToHaveSkills ?? existing.niceToHaveSkills),
      patch.qualifications ?? existing.qualifications,
      patch.experienceMin ?? existing.experienceMin,
      patch.experienceMax ?? existing.experienceMax,
      patch.location ?? existing.location,
      patch.workMode ?? existing.workMode,
      patch.employmentType ?? existing.employmentType,
      patch.salaryMin !== undefined ? patch.salaryMin : existing.salaryMin,
      patch.salaryMax !== undefined ? patch.salaryMax : existing.salaryMax,
      patch.salaryCurrency ?? existing.salaryCurrency,
      JSON.stringify(patch.keywords ?? existing.keywords),
      patch.sourcePortal ?? existing.sourcePortal,
      patch.indeedUrl ?? existing.indeedUrl,
      patch.indeedRefId ?? existing.indeedRefId,
      nextStatus,
      nextPostedAt,
      patch.owner ?? existing.owner,
      nowIso(),
      id
    );

    this.logAudit(
      "hr-admin",
      "job.updated",
      "job",
      id,
      `Updated ${existing.jobCode} (status: ${nextStatus})`
    );
    return this.getJob(id);
  },

  deleteJob(id: string): boolean {
    const existing = this.getJob(id);
    if (!existing) return false;
    const db = getDb();
    db.prepare(`DELETE FROM jobs WHERE id = ?`).run(id);
    this.logAudit("hr-admin", "job.deleted", "job", id, `Deleted ${existing.jobCode}: ${existing.title}`);
    return true;
  },

  // ---------------- CANDIDATES & APPLICATIONS (WITH DEDUPLICATION) ----------------
  upsertCandidateWithApplication(params: {
    jobId: string;
    fullName: string;
    email: string | null;
    phoneRaw: string | null;
    phoneE164: string | null;
    location: string;
    experienceYears: number | null;
    skills: string[];
    education: string;
    source: string;
    resumeFilename: string | null;
    resumePath: string | null;
    resumeText: string | null;
    parsedJson: ParsedResume | null;
    expectedSalary?: string;
    availability?: string;
    category?: ApplicationRecord["category"];
    categoryReason?: string;
    consentStatus?: CandidateRecord["consentStatus"];
    consentNote?: string;
    applicationDate?: string;
  }): {
    candidate: CandidateRecord;
    application: ApplicationRecord;
    deduplicatedCandidate: boolean;
    duplicateApplication: boolean;
  } {
    const db = getDb();
    const ts = nowIso();

    let existingRow: Record<string, unknown> | undefined;
    if (params.phoneE164) {
      existingRow = db
        .prepare(`SELECT * FROM candidates WHERE phone_e164 = ?`)
        .get(params.phoneE164);
    }
    if (!existingRow && params.email) {
      existingRow = db
        .prepare(`SELECT * FROM candidates WHERE email = ?`)
        .get(params.email);
    }

    let candidateId: string;
    let deduplicatedCandidate = false;

    if (existingRow) {
      deduplicatedCandidate = true;
      candidateId = String(existingRow.id);
      const mergedSkills = Array.from(
        new Set([...parseJson<string[]>(existingRow.skills, []), ...params.skills])
      );
      const consentStatus =
        existingRow.consent_status === "Revoked"
          ? "Revoked"
          : params.consentStatus === "Granted"
            ? "Granted"
            : String(existingRow.consent_status);
      const consentAt =
        consentStatus === "Granted"
          ? String(existingRow.consent_at || ts)
          : existingRow.consent_at
            ? String(existingRow.consent_at)
            : null;

      // Guard against unique constraint conflict if merging a second email/phone already owned by another record
      const canSetEmail =
        params.email &&
        !existingRow.email &&
        !db.prepare(`SELECT id FROM candidates WHERE email = ?`).get(params.email);
      const canSetPhone =
        params.phoneE164 &&
        !existingRow.phone_e164 &&
        !db.prepare(`SELECT id FROM candidates WHERE phone_e164 = ?`).get(params.phoneE164);

      db.prepare(
        `UPDATE candidates SET
          full_name = COALESCE(NULLIF(?, ''), full_name),
          email = CASE WHEN ? THEN ? ELSE email END,
          phone_raw = CASE WHEN phone_raw IS NULL OR phone_raw = '' THEN ? ELSE phone_raw END,
          phone_e164 = CASE WHEN ? THEN ? ELSE phone_e164 END,
          location = COALESCE(NULLIF(?, ''), location),
          experience_years = COALESCE(?, experience_years),
          skills = ?,
          education = COALESCE(NULLIF(?, ''), education),
          consent_status = ?,
          consent_note = COALESCE(NULLIF(?, ''), consent_note),
          consent_at = ?,
          updated_at = ?
         WHERE id = ?`
      ).run(
        params.fullName,
        canSetEmail ? 1 : 0,
        params.email,
        params.phoneRaw,
        canSetPhone ? 1 : 0,
        params.phoneE164,
        params.location,
        params.experienceYears,
        JSON.stringify(mergedSkills),
        params.education,
        consentStatus,
        params.consentNote ?? "",
        consentAt,
        ts,
        candidateId
      );
    } else {
      candidateId = crypto.randomUUID();
      const consentStatus = params.consentStatus ?? "Pending";
      db.prepare(
        `INSERT INTO candidates (
          id, full_name, email, phone_raw, phone_e164, location, experience_years,
          skills, education, consent_status, consent_note, consent_at,
          do_not_call, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(
        candidateId,
        params.fullName || "Unnamed Applicant",
        params.email,
        params.phoneRaw,
        params.phoneE164,
        params.location,
        params.experienceYears,
        JSON.stringify(params.skills),
        params.education,
        consentStatus,
        params.consentNote ?? "",
        consentStatus === "Granted" ? ts : null,
        ts,
        ts
      );
    }

    // Check duplicate application for same (job_id, candidate_id)
    const existingApp = db
      .prepare(`SELECT id FROM applications WHERE job_id = ? AND candidate_id = ?`)
      .get(params.jobId, candidateId);

    let applicationId: string;
    let duplicateApplication = false;

    if (existingApp) {
      duplicateApplication = true;
      applicationId = String(existingApp.id);
      if (params.resumeText || params.resumeFilename) {
        db.prepare(
          `UPDATE applications SET
            resume_filename = COALESCE(?, resume_filename),
            resume_path = COALESCE(?, resume_path),
            resume_text = COALESCE(?, resume_text),
            parsed_json = COALESCE(?, parsed_json),
            updated_at = ?
           WHERE id = ?`
        ).run(
          params.resumeFilename,
          params.resumePath,
          params.resumeText,
          params.parsedJson ? JSON.stringify(params.parsedJson) : null,
          ts,
          applicationId
        );
      }
      this.logAudit(
        "hr-admin",
        "application.deduplicated",
        "application",
        applicationId,
        `Consolidated duplicate submission for ${params.fullName}`
      );
    } else {
      applicationId = crypto.randomUUID();
      const autoIncomplete =
        !params.resumeText && !params.phoneE164 && !params.email;
      const defaultCategory = params.category ?? (autoIncomplete ? "Incomplete Profile" : "Unreviewed");
      db.prepare(
        `INSERT INTO applications (
          id, job_id, candidate_id, source, resume_filename, resume_path,
          resume_text, parsed_json, category, category_reason,
          shortlist_status, expected_salary, availability, application_date,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?, ?)`
      ).run(
        applicationId,
        params.jobId,
        candidateId,
        params.source,
        params.resumeFilename,
        params.resumePath,
        params.resumeText,
        params.parsedJson ? JSON.stringify(params.parsedJson) : null,
        defaultCategory,
        params.categoryReason ?? (autoIncomplete ? "Missing resume, email, and valid phone" : ""),
        params.expectedSalary ?? "",
        params.availability ?? "",
        params.applicationDate || ts,
        ts,
        ts
      );

      this.logAudit(
        "hr-admin",
        deduplicatedCandidate ? "application.created_existing_candidate" : "application.created",
        "application",
        applicationId,
        `${params.fullName} via ${params.source}`
      );
    }

    return {
      candidate: this.getCandidate(candidateId)!,
      application: this.getApplication(applicationId)!,
      deduplicatedCandidate,
      duplicateApplication,
    };
  },

  getCandidate(id: string): CandidateRecord | null {
    const db = getDb();
    const row = db.prepare(`SELECT * FROM candidates WHERE id = ?`).get(id);
    return row ? mapCandidate(row) : null;
  },

  updateCandidateAndApplication(
    candidateId: string,
    patch: {
      fullName?: string;
      location?: string;
      experienceYears?: number | null;
      skills?: string[];
      education?: string;
      consentStatus?: CandidateRecord["consentStatus"];
      consentNote?: string;
      doNotCall?: boolean;
      applicationId?: string;
      category?: ApplicationRecord["category"];
      categoryReason?: string;
      shortlistStatus?: ApplicationRecord["shortlistStatus"];
      shortlistPriority?: ApplicationRecord["shortlistPriority"];
      screeningRemarks?: string;
      expectedSalary?: string;
      availability?: string;
    }
  ): { candidate: CandidateRecord | null; application: ApplicationRecord | null } {
    const existing = this.getCandidate(candidateId);
    if (!existing) return { candidate: null, application: null };
    const db = getDb();
    const ts = nowIso();

    const nextConsent = patch.consentStatus ?? existing.consentStatus;
    const nextDnc =
      patch.doNotCall !== undefined
        ? patch.doNotCall
        : nextConsent === "Revoked"
          ? true
          : existing.doNotCall;
    const nextConsentAt =
      nextConsent === "Granted"
        ? existing.consentAt || ts
        : existing.consentAt;
    const nextOptOutAt = nextDnc ? existing.optOutAt || ts : null;

    db.prepare(
      `UPDATE candidates SET
        full_name = ?, location = ?, experience_years = ?, skills = ?,
        education = ?, consent_status = ?, consent_note = ?, consent_at = ?,
        do_not_call = ?, opt_out_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      patch.fullName ?? existing.fullName,
      patch.location ?? existing.location,
      patch.experienceYears !== undefined ? patch.experienceYears : existing.experienceYears,
      JSON.stringify(patch.skills ?? existing.skills),
      patch.education ?? existing.education,
      nextConsent,
      patch.consentNote ?? existing.consentNote,
      nextConsentAt,
      nextDnc ? 1 : 0,
      nextOptOutAt,
      ts,
      candidateId
    );

    let updatedApp: ApplicationRecord | null = null;
    if (patch.applicationId) {
      const appRow = db
        .prepare(`SELECT * FROM applications WHERE id = ? AND candidate_id = ?`)
        .get(patch.applicationId, candidateId);
      if (appRow) {
        db.prepare(
          `UPDATE applications SET
            category = ?, category_reason = ?, shortlist_status = ?,
            shortlist_priority = ?, screening_remarks = ?,
            expected_salary = ?, availability = ?, updated_at = ?
           WHERE id = ?`
        ).run(
          patch.category ?? String(appRow.category),
          patch.categoryReason ?? String(appRow.category_reason ?? ""),
          patch.shortlistStatus ?? String(appRow.shortlist_status),
          patch.shortlistPriority !== undefined
            ? patch.shortlistPriority
            : appRow.shortlist_priority
              ? String(appRow.shortlist_priority)
              : null,
          patch.screeningRemarks ?? String(appRow.screening_remarks ?? ""),
          patch.expectedSalary ?? String(appRow.expected_salary ?? ""),
          patch.availability ?? String(appRow.availability ?? ""),
          ts,
          patch.applicationId
        );
        updatedApp = this.getApplication(patch.applicationId);
      }
    }

    this.logAudit(
      "hr-admin",
      nextDnc && !existing.doNotCall ? "candidate.opted_out" : "candidate.updated",
      "candidate",
      candidateId,
      `Updated ${existing.fullName}${patch.shortlistStatus ? ` • shortlist=${patch.shortlistStatus}` : ""}${patch.category ? ` • category=${patch.category}` : ""}`
    );

    return { candidate: this.getCandidate(candidateId), application: updatedApp };
  },

  deleteCandidate(candidateId: string): boolean {
    const existing = this.getCandidate(candidateId);
    if (!existing) return false;
    const db = getDb();
    db.prepare(`DELETE FROM candidates WHERE id = ?`).run(candidateId);
    this.logAudit("hr-admin", "candidate.deleted", "candidate", candidateId, `Deleted ${existing.fullName}`);
    return true;
  },

  listApplications(filters?: {
    jobId?: string;
    category?: string;
    shortlistStatus?: string;
    search?: string;
  }): ApplicationRecord[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT a.*, j.title AS job_title, j.job_code
         FROM applications a
         JOIN jobs j ON j.id = a.job_id
         ORDER BY a.created_at DESC`
      )
      .all();

    let results = rows.map((row) => {
      const appId = String(row.id);
      const candId = String(row.candidate_id);
      const candRow = db.prepare(`SELECT * FROM candidates WHERE id = ?`).get(candId);
      const scoreRow = db
        .prepare(
          `SELECT * FROM ai_scores WHERE application_id = ? ORDER BY created_at DESC LIMIT 1`
        )
        .get(appId);
      const callStats = db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM call_logs WHERE application_id = ? AND outcome != 'Blocked'`
        )
        .get(appId);
      const lastCallRow = db
        .prepare(
          `SELECT outcome FROM call_logs WHERE application_id = ? ORDER BY started_at DESC LIMIT 1`
        )
        .get(appId);

      return {
        id: appId,
        jobId: String(row.job_id),
        candidateId: candId,
        source: String(row.source),
        resumeFilename: row.resume_filename ? String(row.resume_filename) : null,
        resumePath: row.resume_path ? String(row.resume_path) : null,
        resumeText: row.resume_text ? String(row.resume_text) : null,
        parsedJson: parseJson<ParsedResume | null>(row.parsed_json, null),
        category: String(row.category) as ApplicationRecord["category"],
        categoryReason: String(row.category_reason ?? ""),
        shortlistStatus: String(row.shortlist_status) as ApplicationRecord["shortlistStatus"],
        shortlistPriority: row.shortlist_priority
          ? (String(row.shortlist_priority) as ApplicationRecord["shortlistPriority"])
          : null,
        screeningRemarks: String(row.screening_remarks ?? ""),
        expectedSalary: String(row.expected_salary ?? ""),
        availability: String(row.availability ?? ""),
        applicationDate: String(row.application_date),
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        jobTitle: String(row.job_title),
        jobCode: String(row.job_code),
        candidate: candRow ? mapCandidate(candRow) : undefined,
        latestScore: scoreRow ? mapScore(scoreRow) : null,
        callCount: Number(callStats?.cnt ?? 0),
        lastCallOutcome: lastCallRow
          ? (String(lastCallRow.outcome) as CallLogRecord["outcome"])
          : null,
      } satisfies ApplicationRecord;
    });

    if (filters?.jobId) {
      results = results.filter((a) => a.jobId === filters.jobId);
    }
    if (filters?.category) {
      results = results.filter((a) => a.category === filters.category);
    }
    if (filters?.shortlistStatus) {
      results = results.filter((a) => a.shortlistStatus === filters.shortlistStatus);
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      results = results.filter(
        (a) =>
          (a.candidate?.fullName ?? "").toLowerCase().includes(q) ||
          (a.candidate?.email ?? "").toLowerCase().includes(q) ||
          (a.candidate?.phoneE164 ?? "").toLowerCase().includes(q) ||
          (a.candidate?.skills ?? []).join(" ").toLowerCase().includes(q) ||
          (a.jobTitle ?? "").toLowerCase().includes(q)
      );
    }
    return results;
  },

  getApplication(id: string): ApplicationRecord | null {
    return this.listApplications().find((a) => a.id === id) ?? null;
  },

  saveAiScore(input: Omit<AiScoreRecord, "id" | "createdAt">): AiScoreRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const ts = nowIso();
    db.prepare(
      `INSERT INTO ai_scores (
        id, application_id, score_total, breakdown_json, strengths_json,
        missing_skills_json, evidence_quotes_json, recommendation,
        model_version, pii_redacted, scored_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.applicationId,
      Math.max(0, Math.min(100, Math.round(input.scoreTotal))),
      JSON.stringify(input.breakdown),
      JSON.stringify(input.strengths),
      JSON.stringify(input.missingSkills),
      JSON.stringify(input.evidenceQuotes),
      input.recommendation,
      input.modelVersion,
      input.piiRedacted ? 1 : 0,
      input.scoredBy,
      ts
    );

    this.logAudit(
      "system",
      "application.scored",
      "application",
      input.applicationId,
      `Score ${input.scoreTotal}/100 via ${input.scoredBy} (${input.modelVersion}), PII redacted: ${input.piiRedacted}`
    );

    const row = db.prepare(`SELECT * FROM ai_scores WHERE id = ?`).get(id)!;
    return mapScore(row);
  },

  // ---------------- CALL LOGS ----------------
  listCallLogs(candidateId?: string): CallLogRecord[] {
    const db = getDb();
    const sql = candidateId
      ? `SELECT cl.*, c.full_name AS candidate_name, j.title AS job_title
         FROM call_logs cl
         JOIN candidates c ON c.id = cl.candidate_id
         JOIN applications a ON a.id = cl.application_id
         JOIN jobs j ON j.id = a.job_id
         WHERE cl.candidate_id = ?
         ORDER BY cl.started_at DESC`
      : `SELECT cl.*, c.full_name AS candidate_name, j.title AS job_title
         FROM call_logs cl
         JOIN candidates c ON c.id = cl.candidate_id
         JOIN applications a ON a.id = cl.application_id
         JOIN jobs j ON j.id = a.job_id
         ORDER BY cl.started_at DESC`;
    const rows = candidateId ? db.prepare(sql).all(candidateId) : db.prepare(sql).all();
    return rows.map(mapCallLog);
  },

  recordCallLog(input: Omit<CallLogRecord, "id" | "candidateName" | "jobTitle">): CallLogRecord {
    const db = getDb();
    const id = crypto.randomUUID();
    const ts = nowIso();

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `INSERT INTO call_logs (
          id, application_id, candidate_id, provider_call_sid, provider, is_test,
          phone_masked, attempt_no, consent_verified, outcome, blocked_reason,
          opt_out_flag, human_callback_flag, duration_sec, transcript, summary,
          recording_url, next_action, started_at, ended_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        input.applicationId,
        input.candidateId,
        input.providerCallSid,
        input.provider,
        input.isTest ? 1 : 0,
        input.phoneMasked,
        input.attemptNo,
        input.consentVerified ? 1 : 0,
        input.outcome,
        input.blockedReason,
        input.optOutFlag ? 1 : 0,
        input.humanCallbackFlag ? 1 : 0,
        input.durationSec,
        input.transcript,
        input.summary,
        input.recordingUrl,
        input.nextAction,
        input.startedAt || ts,
        input.endedAt
      );

      // Atomic opt-out propagation
      if (input.optOutFlag || input.outcome === "Opted Out") {
        db.prepare(
          `UPDATE candidates SET do_not_call = 1, consent_status = 'Revoked', opt_out_at = ?, updated_at = ?
           WHERE id = ?`
        ).run(ts, ts, input.candidateId);
      }

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    this.logAudit(
      input.isTest ? "calling-test" : "calling-engine",
      input.optOutFlag ? "call.opted_out" : `call.${input.outcome.toLowerCase().replace(/\s+/g, "_")}`,
      "call",
      id,
      `${input.provider} (${input.isTest ? "TEST" : "LIVE"}) • ${input.outcome}${input.blockedReason ? ` — ${input.blockedReason}` : ""}`
    );

    const row = db
      .prepare(
        `SELECT cl.*, c.full_name AS candidate_name, j.title AS job_title
         FROM call_logs cl
         JOIN candidates c ON c.id = cl.candidate_id
         JOIN applications a ON a.id = cl.application_id
         JOIN jobs j ON j.id = a.job_id
         WHERE cl.id = ?`
      )
      .get(id)!;
    return mapCallLog(row);
  },

  upsertCallStatusBySid(
    providerCallSid: string,
    patch: {
      outcome: CallLogRecord["outcome"];
      durationSec?: number;
      transcript?: string;
      summary?: string;
      recordingUrl?: string | null;
      optOutFlag?: boolean;
      humanCallbackFlag?: boolean;
      nextAction?: string;
    }
  ): CallLogRecord | null {
    const db = getDb();
    const existing = db
      .prepare(`SELECT * FROM call_logs WHERE provider_call_sid = ?`)
      .get(providerCallSid);
    if (!existing) return null;
    const ts = nowIso();
    const optOut = Boolean(patch.optOutFlag || patch.outcome === "Opted Out");

    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        `UPDATE call_logs SET
          outcome = ?,
          duration_sec = COALESCE(?, duration_sec),
          transcript = CASE WHEN ? != '' THEN ? ELSE transcript END,
          summary = CASE WHEN ? != '' THEN ? ELSE summary END,
          recording_url = COALESCE(?, recording_url),
          opt_out_flag = CASE WHEN ? = 1 THEN 1 ELSE opt_out_flag END,
          human_callback_flag = CASE WHEN ? = 1 THEN 1 ELSE human_callback_flag END,
          next_action = CASE WHEN ? != '' THEN ? ELSE next_action END,
          ended_at = ?
         WHERE provider_call_sid = ?`
      ).run(
        patch.outcome,
        patch.durationSec ?? null,
        patch.transcript ?? "",
        patch.transcript ?? "",
        patch.summary ?? "",
        patch.summary ?? "",
        patch.recordingUrl ?? null,
        optOut ? 1 : 0,
        patch.humanCallbackFlag ? 1 : 0,
        patch.nextAction ?? "",
        patch.nextAction ?? "",
        ts,
        providerCallSid
      );

      if (optOut) {
        db.prepare(
          `UPDATE candidates SET do_not_call = 1, consent_status = 'Revoked', opt_out_at = ?, updated_at = ?
           WHERE id = ?`
        ).run(ts, ts, String(existing.candidate_id));
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    this.logAudit(
      "webhook",
      optOut ? "call.webhook_opted_out" : "call.webhook_updated",
      "call",
      String(existing.id),
      `SID=${providerCallSid} outcome=${patch.outcome}`
    );

    const row = db
      .prepare(
        `SELECT cl.*, c.full_name AS candidate_name, j.title AS job_title
         FROM call_logs cl
         JOIN candidates c ON c.id = cl.candidate_id
         JOIN applications a ON a.id = cl.application_id
         JOIN jobs j ON j.id = a.job_id
         WHERE cl.provider_call_sid = ?`
      )
      .get(providerCallSid)!;
    return mapCallLog(row);
  },

  // ---------------- INTERVIEWS ----------------
  listInterviews(): InterviewRecord[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT i.*, c.full_name AS candidate_name, c.email AS candidate_email,
                c.phone_e164 AS candidate_phone, j.title AS job_title
         FROM interviews i
         JOIN candidates c ON c.id = i.candidate_id
         JOIN jobs j ON j.id = i.job_id
         ORDER BY i.scheduled_at ASC`
      )
      .all();
    return rows.map(mapInterview);
  },

  createInterview(input: {
    applicationId: string;
    scheduledAt: string;
    timezone: string;
    mode: InterviewRecord["mode"];
    venueOrLink: string;
    interviewer: string;
    status: InterviewRecord["status"];
    confirmationSent: boolean;
    notes: string;
  }): InterviewRecord | null {
    const app = this.getApplication(input.applicationId);
    if (!app) return null;
    const db = getDb();
    const id = crypto.randomUUID();
    const ts = nowIso();

    db.prepare(
      `INSERT INTO interviews (
        id, application_id, candidate_id, job_id, scheduled_at, timezone,
        mode, venue_or_link, interviewer, status, confirmation_sent, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      app.id,
      app.candidateId,
      app.jobId,
      input.scheduledAt,
      input.timezone,
      input.mode,
      input.venueOrLink,
      input.interviewer,
      input.status,
      input.confirmationSent ? 1 : 0,
      input.notes,
      ts,
      ts
    );

    this.logAudit(
      "hr-admin",
      "interview.scheduled",
      "interview",
      id,
      `${app.candidate?.fullName ?? "Candidate"} — ${app.jobTitle} (${input.mode}, ${input.status})`
    );
    return this.listInterviews().find((i) => i.id === id) ?? null;
  },

  updateInterview(id: string, patch: Partial<InterviewRecord>): InterviewRecord | null {
    const existing = this.listInterviews().find((i) => i.id === id);
    if (!existing) return null;
    const db = getDb();
    const nextStatus = patch.status ?? existing.status;
    const ackAt =
      patch.acknowledgedAt !== undefined
        ? patch.acknowledgedAt
        : nextStatus === "Scheduled" && !existing.acknowledgedAt
          ? nowIso()
          : existing.acknowledgedAt;

    db.prepare(
      `UPDATE interviews SET
        scheduled_at = ?, timezone = ?, mode = ?, venue_or_link = ?,
        interviewer = ?, status = ?, confirmation_sent = ?, acknowledged_at = ?,
        notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      patch.scheduledAt ?? existing.scheduledAt,
      patch.timezone ?? existing.timezone,
      patch.mode ?? existing.mode,
      patch.venueOrLink ?? existing.venueOrLink,
      patch.interviewer ?? existing.interviewer,
      nextStatus,
      patch.confirmationSent !== undefined
        ? patch.confirmationSent
          ? 1
          : 0
        : existing.confirmationSent
          ? 1
          : 0,
      ackAt,
      patch.notes ?? existing.notes,
      nowIso(),
      id
    );

    this.logAudit(
      "hr-admin",
      "interview.updated",
      "interview",
      id,
      `Status=${nextStatus} (${existing.candidateName ?? ""})`
    );
    return this.listInterviews().find((i) => i.id === id) ?? null;
  },

  deleteInterview(id: string): boolean {
    const db = getDb();
    const res = db.prepare(`DELETE FROM interviews WHERE id = ?`).run(id);
    if (res.changes > 0) {
      this.logAudit("hr-admin", "interview.deleted", "interview", id, "Removed interview slot");
      return true;
    }
    return false;
  },

  // ---------------- DASHBOARD METRICS ----------------
  getDashboardMetrics(): DashboardMetrics {
    const jobs = this.listJobs();
    const apps = this.listApplications();
    const calls = this.listCallLogs();
    const interviews = this.listInterviews();
    const candidatesRows = getDb().prepare(`SELECT COUNT(*) AS cnt, SUM(CASE WHEN do_not_call = 1 THEN 1 ELSE 0 END) AS dnc FROM candidates`).get();

    const totalCandidates = Number(candidatesRows?.cnt ?? 0);
    const optOutCount = Number(candidatesRows?.dnc ?? 0);

    const categoryCounts: Record<string, number> = {};
    for (const a of apps) {
      categoryCounts[a.category] = (categoryCounts[a.category] ?? 0) + 1;
    }

    const callOutcomeCounts: Record<string, number> = {};
    for (const c of calls) {
      callOutcomeCounts[c.outcome] = (callOutcomeCounts[c.outcome] ?? 0) + 1;
    }

    const interviewStatusCounts: Record<string, number> = {};
    for (const i of interviews) {
      interviewStatusCounts[i.status] = (interviewStatusCounts[i.status] ?? 0) + 1;
    }

    const shortlisted = apps.filter((a) => a.shortlistStatus === "Shortlisted");
    const callsCompleted = calls.filter(
      (c) => !["Blocked", "Initiated"].includes(c.outcome)
    ).length;
    const callsBlocked = calls.filter((c) => c.outcome === "Blocked").length;
    const validAttempts = calls.filter((c) => c.outcome !== "Blocked").length;
    const answeredCalls = calls.filter((c) =>
      ["Answered", "Interested", "Not Interested", "Callback Requested", "Opted Out"].includes(
        c.outcome
      )
    ).length;
    const interestedCalls = calls.filter((c) => c.outcome === "Interested").length;

    const shortlistedIdsWithCalls = new Set(
      calls.filter((c) => c.outcome !== "Blocked").map((c) => c.applicationId)
    );
    const callsPending = shortlisted.filter((a) => !shortlistedIdsWithCalls.has(a.id)).length;

    const roundPct = (num: number, den: number) =>
      den === 0 ? 0 : Math.round((num / den) * 1000) / 10;

    return {
      databaseEngine: "sqlite",
      activeJobs: jobs.filter((j) => j.status === "Live").length,
      totalJobs: jobs.length,
      liveIndeedJobs: jobs.filter(
        (j) => j.status === "Live" && j.sourcePortal.toLowerCase().includes("indeed")
      ).length,
      totalCandidates,
      totalApplications: apps.length,
      pendingScreening: apps.filter((a) => a.category === "Unreviewed").length,
      aiScoredCandidates: apps.filter((a) => Boolean(a.latestScore)).length,
      shortlistedCandidates: shortlisted.length,
      onHoldCandidates: apps.filter((a) => a.shortlistStatus === "On Hold").length,
      notShortlistedCandidates: apps.filter((a) => a.shortlistStatus === "Not Shortlisted").length,
      callsCompleted,
      callsPending,
      callsBlocked,
      optOutCount,
      interviewsScheduled: interviews.length,
      interviewsConfirmed: interviews.filter((i) => i.status === "Scheduled" || i.status === "Completed").length,
      categoryCounts,
      callOutcomeCounts,
      interviewStatusCounts,
      conversionRates: {
        shortlistRate: roundPct(shortlisted.length, apps.length),
        connectRate: roundPct(answeredCalls, validAttempts),
        interestRate: roundPct(interestedCalls, answeredCalls),
        interviewRate: roundPct(interviews.length, shortlisted.length),
      },
      recentAudit: this.listAuditLogs(12),
    };
  },
};
