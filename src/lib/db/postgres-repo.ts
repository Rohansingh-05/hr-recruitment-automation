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
import { getPostgresPool } from "./postgres";

function parseJson<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "object") return val as T;
  if (typeof val === "string" && val) {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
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
    postedAt: toIsoOrNull(row.posted_at),
    owner: String(row.owner ?? "HR Team"),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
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
    consentAt: toIsoOrNull(row.consent_at),
    doNotCall: Boolean(row.do_not_call),
    optOutAt: toIsoOrNull(row.opt_out_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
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
    createdAt: toIso(row.created_at),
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
    startedAt: toIso(row.started_at),
    endedAt: toIsoOrNull(row.ended_at),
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
    scheduledAt: toIso(row.scheduled_at),
    timezone: String(row.timezone ?? "Asia/Kolkata"),
    mode: String(row.mode) as InterviewRecord["mode"],
    venueOrLink: String(row.venue_or_link),
    interviewer: String(row.interviewer),
    status: String(row.status) as InterviewRecord["status"],
    confirmationSent: Boolean(row.confirmation_sent),
    acknowledgedAt: toIsoOrNull(row.acknowledged_at),
    notes: String(row.notes ?? ""),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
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
    createdAt: toIso(row.created_at),
  };
}

export const postgresDb = {
  async logAudit(
    actor: string,
    action: string,
    entityType: string,
    entityId: string,
    details = ""
  ): Promise<void> {
    const pool = getPostgresPool();
    await pool.query(
      `INSERT INTO audit_logs (actor, action, entity_type, entity_id, details)
       VALUES ($1, $2, $3, $4, $5)`,
      [actor, action, entityType, entityId, details]
    );
  },

  async listAuditLogs(limit = 50): Promise<AuditLogRecord[]> {
    const pool = getPostgresPool();
    const res = await pool.query(
      `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1`,
      [limit]
    );
    return res.rows.map(mapAudit);
  },

  // ---------------- JOBS ----------------
  async listJobs(): Promise<JobRecord[]> {
    const pool = getPostgresPool();
    const res = await pool.query(
      `SELECT j.*, COUNT(a.id)::int AS application_count
       FROM jobs j
       LEFT JOIN applications a ON a.job_id = j.id
       GROUP BY j.id
       ORDER BY j.created_at DESC`
    );
    return res.rows.map(mapJob);
  },

  async getJob(id: string): Promise<JobRecord | null> {
    const pool = getPostgresPool();
    const res = await pool.query(
      `SELECT j.*, COUNT(a.id)::int AS application_count
       FROM jobs j
       LEFT JOIN applications a ON a.job_id = j.id
       WHERE j.id = $1
       GROUP BY j.id`,
      [id]
    );
    return res.rows[0] ? mapJob(res.rows[0]) : null;
  },

  async createJob(
    input: Omit<JobRecord, "id" | "jobCode" | "createdAt" | "updatedAt">
  ): Promise<JobRecord> {
    const pool = getPostgresPool();
    const id = crypto.randomUUID();
    const countRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM jobs`);
    const seq = Number(countRes.rows[0]?.cnt ?? 0) + 1;
    const jobCode = `JOB-${String(seq).padStart(3, "0")}-${id.slice(0, 4).toUpperCase()}`;
    const postedAt =
      input.status === "Live" ? input.postedAt || new Date().toISOString() : input.postedAt || null;

    await pool.query(
      `INSERT INTO jobs (
        id, job_code, title, department, description, responsibilities,
        must_have_skills, nice_to_have_skills, qualifications,
        experience_min, experience_max, location, work_mode, employment_type,
        salary_min, salary_max, salary_currency, keywords, source_portal,
        indeed_url, indeed_ref_id, status, posted_at, owner
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19,$20,$21,$22,$23,$24
      )`,
      [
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
      ]
    );
    await this.logAudit("hr-admin", "job.created", "job", id, `${jobCode}: ${input.title} (${input.status})`);
    return (await this.getJob(id))!;
  },

  async updateJob(id: string, patch: Partial<JobRecord>): Promise<JobRecord | null> {
    const existing = await this.getJob(id);
    if (!existing) return null;
    const pool = getPostgresPool();
    const nextStatus = patch.status ?? existing.status;
    const nextPostedAt =
      patch.postedAt !== undefined
        ? patch.postedAt
        : nextStatus === "Live" && !existing.postedAt
          ? new Date().toISOString()
          : existing.postedAt;

    await pool.query(
      `UPDATE jobs SET
        title=$1, department=$2, description=$3, responsibilities=$4,
        must_have_skills=$5::jsonb, nice_to_have_skills=$6::jsonb, qualifications=$7,
        experience_min=$8, experience_max=$9, location=$10, work_mode=$11,
        employment_type=$12, salary_min=$13, salary_max=$14, salary_currency=$15,
        keywords=$16::jsonb, source_portal=$17, indeed_url=$18, indeed_ref_id=$19,
        status=$20, posted_at=$21, owner=$22, updated_at=now()
       WHERE id=$23`,
      [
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
        id,
      ]
    );
    await this.logAudit("hr-admin", "job.updated", "job", id, `Updated ${existing.jobCode} (status: ${nextStatus})`);
    return this.getJob(id);
  },

  async deleteJob(id: string): Promise<boolean> {
    const existing = await this.getJob(id);
    if (!existing) return false;
    await getPostgresPool().query(`DELETE FROM jobs WHERE id = $1`, [id]);
    await this.logAudit("hr-admin", "job.deleted", "job", id, `Deleted ${existing.jobCode}: ${existing.title}`);
    return true;
  },

  // ---------------- CANDIDATES & APPLICATIONS ----------------
  async upsertCandidateWithApplication(params: {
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
  }): Promise<{
    candidate: CandidateRecord;
    application: ApplicationRecord;
    deduplicatedCandidate: boolean;
    duplicateApplication: boolean;
  }> {
    const pool = getPostgresPool();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      let existingRow: Record<string, unknown> | undefined;
      if (params.phoneE164) {
        const r = await client.query(`SELECT * FROM candidates WHERE phone_e164 = $1`, [
          params.phoneE164,
        ]);
        existingRow = r.rows[0];
      }
      if (!existingRow && params.email) {
        const r = await client.query(`SELECT * FROM candidates WHERE email = $1`, [
          params.email,
        ]);
        existingRow = r.rows[0];
      }

      let candidateId: string;
      let deduplicatedCandidate = false;
      const ts = new Date().toISOString();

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
            ? toIsoOrNull(existingRow.consent_at) || ts
            : toIsoOrNull(existingRow.consent_at);

        const emailOwner =
          params.email && !existingRow.email
            ? (await client.query(`SELECT id FROM candidates WHERE email = $1`, [params.email])).rows[0]
            : null;
        const phoneOwner =
          params.phoneE164 && !existingRow.phone_e164
            ? (
                await client.query(`SELECT id FROM candidates WHERE phone_e164 = $1`, [
                  params.phoneE164,
                ])
              ).rows[0]
            : null;

        await client.query(
          `UPDATE candidates SET
            full_name = COALESCE(NULLIF($1, ''), full_name),
            email = CASE WHEN $2 THEN $3 ELSE email END,
            phone_raw = CASE WHEN phone_raw IS NULL OR phone_raw = '' THEN $4 ELSE phone_raw END,
            phone_e164 = CASE WHEN $5 THEN $6 ELSE phone_e164 END,
            location = COALESCE(NULLIF($7, ''), location),
            experience_years = COALESCE($8, experience_years),
            skills = $9::jsonb,
            education = COALESCE(NULLIF($10, ''), education),
            consent_status = $11,
            consent_note = COALESCE(NULLIF($12, ''), consent_note),
            consent_at = $13,
            updated_at = now()
           WHERE id = $14`,
          [
            params.fullName,
            Boolean(params.email && !existingRow.email && !emailOwner),
            params.email,
            params.phoneRaw,
            Boolean(params.phoneE164 && !existingRow.phone_e164 && !phoneOwner),
            params.phoneE164,
            params.location,
            params.experienceYears,
            JSON.stringify(mergedSkills),
            params.education,
            consentStatus,
            params.consentNote ?? "",
            consentAt,
            candidateId,
          ]
        );
      } else {
        candidateId = crypto.randomUUID();
        const consentStatus = params.consentStatus ?? "Pending";
        await client.query(
          `INSERT INTO candidates (
            id, full_name, email, phone_raw, phone_e164, location, experience_years,
            skills, education, consent_status, consent_note, consent_at, do_not_call
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,false)`,
          [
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
          ]
        );
      }

      const existingAppRes = await client.query(
        `SELECT id FROM applications WHERE job_id = $1 AND candidate_id = $2`,
        [params.jobId, candidateId]
      );

      let applicationId: string;
      let duplicateApplication = false;

      if (existingAppRes.rows[0]) {
        duplicateApplication = true;
        applicationId = String(existingAppRes.rows[0].id);
        if (params.resumeText || params.resumeFilename) {
          await client.query(
            `UPDATE applications SET
              resume_filename = COALESCE($1, resume_filename),
              resume_path = COALESCE($2, resume_path),
              resume_text = COALESCE($3, resume_text),
              parsed_json = COALESCE($4::jsonb, parsed_json),
              updated_at = now()
             WHERE id = $5`,
            [
              params.resumeFilename,
              params.resumePath,
              params.resumeText,
              params.parsedJson ? JSON.stringify(params.parsedJson) : null,
              applicationId,
            ]
          );
        }
      } else {
        applicationId = crypto.randomUUID();
        const autoIncomplete = !params.resumeText && !params.phoneE164 && !params.email;
        const defaultCategory =
          params.category ?? (autoIncomplete ? "Incomplete Profile" : "Unreviewed");
        await client.query(
          `INSERT INTO applications (
            id, job_id, candidate_id, source, resume_filename, resume_path,
            resume_text, parsed_json, category, category_reason,
            shortlist_status, expected_salary, availability, application_date
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,'Pending',$11,$12,$13)`,
          [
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
          ]
        );
      }

      await client.query("COMMIT");

      await this.logAudit(
        "hr-admin",
        duplicateApplication
          ? "application.deduplicated"
          : deduplicatedCandidate
            ? "application.created_existing_candidate"
            : "application.created",
        "application",
        applicationId,
        `${params.fullName} via ${params.source}`
      );

      return {
        candidate: (await this.getCandidate(candidateId))!,
        application: (await this.getApplication(applicationId))!,
        deduplicatedCandidate,
        duplicateApplication,
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  },

  async getCandidate(id: string): Promise<CandidateRecord | null> {
    const res = await getPostgresPool().query(`SELECT * FROM candidates WHERE id = $1`, [id]);
    return res.rows[0] ? mapCandidate(res.rows[0]) : null;
  },

  async updateCandidateAndApplication(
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
  ): Promise<{ candidate: CandidateRecord | null; application: ApplicationRecord | null }> {
    const existing = await this.getCandidate(candidateId);
    if (!existing) return { candidate: null, application: null };
    const pool = getPostgresPool();
    const ts = new Date().toISOString();

    const nextConsent = patch.consentStatus ?? existing.consentStatus;
    const nextDnc =
      patch.doNotCall !== undefined
        ? patch.doNotCall
        : nextConsent === "Revoked"
          ? true
          : existing.doNotCall;
    const nextConsentAt = nextConsent === "Granted" ? existing.consentAt || ts : existing.consentAt;
    const nextOptOutAt = nextDnc ? existing.optOutAt || ts : null;

    await pool.query(
      `UPDATE candidates SET
        full_name=$1, location=$2, experience_years=$3, skills=$4::jsonb,
        education=$5, consent_status=$6, consent_note=$7, consent_at=$8,
        do_not_call=$9, opt_out_at=$10, updated_at=now()
       WHERE id=$11`,
      [
        patch.fullName ?? existing.fullName,
        patch.location ?? existing.location,
        patch.experienceYears !== undefined ? patch.experienceYears : existing.experienceYears,
        JSON.stringify(patch.skills ?? existing.skills),
        patch.education ?? existing.education,
        nextConsent,
        patch.consentNote ?? existing.consentNote,
        nextConsentAt,
        nextDnc,
        nextOptOutAt,
        candidateId,
      ]
    );

    let updatedApp: ApplicationRecord | null = null;
    if (patch.applicationId) {
      const appRes = await pool.query(
        `SELECT * FROM applications WHERE id = $1 AND candidate_id = $2`,
        [patch.applicationId, candidateId]
      );
      const appRow = appRes.rows[0];
      if (appRow) {
        await pool.query(
          `UPDATE applications SET
            category=$1, category_reason=$2, shortlist_status=$3,
            shortlist_priority=$4, screening_remarks=$5,
            expected_salary=$6, availability=$7, updated_at=now()
           WHERE id=$8`,
          [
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
            patch.applicationId,
          ]
        );
        updatedApp = await this.getApplication(patch.applicationId);
      }
    }

    await this.logAudit(
      "hr-admin",
      nextDnc && !existing.doNotCall ? "candidate.opted_out" : "candidate.updated",
      "candidate",
      candidateId,
      `Updated ${existing.fullName}${patch.shortlistStatus ? ` • shortlist=${patch.shortlistStatus}` : ""}`
    );

    return { candidate: await this.getCandidate(candidateId), application: updatedApp };
  },

  async deleteCandidate(candidateId: string): Promise<boolean> {
    const existing = await this.getCandidate(candidateId);
    if (!existing) return false;
    await getPostgresPool().query(`DELETE FROM candidates WHERE id = $1`, [candidateId]);
    await this.logAudit("hr-admin", "candidate.deleted", "candidate", candidateId, `Deleted ${existing.fullName}`);
    return true;
  },

  async listApplications(filters?: {
    jobId?: string;
    category?: string;
    shortlistStatus?: string;
    search?: string;
  }): Promise<ApplicationRecord[]> {
    const pool = getPostgresPool();
    const res = await pool.query(
      `SELECT a.*, j.title AS job_title, j.job_code
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       ORDER BY a.created_at DESC`
    );

    const results: ApplicationRecord[] = [];
    for (const row of res.rows) {
      const appId = String(row.id);
      const candId = String(row.candidate_id);
      const [candRes, scoreRes, callStatsRes, lastCallRes] = await Promise.all([
        pool.query(`SELECT * FROM candidates WHERE id = $1`, [candId]),
        pool.query(
          `SELECT * FROM ai_scores WHERE application_id = $1 ORDER BY created_at DESC LIMIT 1`,
          [appId]
        ),
        pool.query(
          `SELECT COUNT(*)::int AS cnt FROM call_logs WHERE application_id = $1 AND outcome != 'Blocked'`,
          [appId]
        ),
        pool.query(
          `SELECT outcome FROM call_logs WHERE application_id = $1 ORDER BY started_at DESC LIMIT 1`,
          [appId]
        ),
      ]);

      results.push({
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
        applicationDate: toIso(row.application_date),
        createdAt: toIso(row.created_at),
        updatedAt: toIso(row.updated_at),
        jobTitle: String(row.job_title),
        jobCode: String(row.job_code),
        candidate: candRes.rows[0] ? mapCandidate(candRes.rows[0]) : undefined,
        latestScore: scoreRes.rows[0] ? mapScore(scoreRes.rows[0]) : null,
        callCount: Number(callStatsRes.rows[0]?.cnt ?? 0),
        lastCallOutcome: lastCallRes.rows[0]
          ? (String(lastCallRes.rows[0].outcome) as CallLogRecord["outcome"])
          : null,
      });
    }

    let filtered = results;
    if (filters?.jobId) filtered = filtered.filter((a) => a.jobId === filters.jobId);
    if (filters?.category) filtered = filtered.filter((a) => a.category === filters.category);
    if (filters?.shortlistStatus) {
      filtered = filtered.filter((a) => a.shortlistStatus === filters.shortlistStatus);
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      filtered = filtered.filter(
        (a) =>
          (a.candidate?.fullName ?? "").toLowerCase().includes(q) ||
          (a.candidate?.email ?? "").toLowerCase().includes(q) ||
          (a.candidate?.phoneE164 ?? "").toLowerCase().includes(q) ||
          (a.candidate?.skills ?? []).join(" ").toLowerCase().includes(q) ||
          (a.jobTitle ?? "").toLowerCase().includes(q)
      );
    }
    return filtered;
  },

  async getApplication(id: string): Promise<ApplicationRecord | null> {
    const all = await this.listApplications();
    return all.find((a) => a.id === id) ?? null;
  },

  async saveAiScore(input: Omit<AiScoreRecord, "id" | "createdAt">): Promise<AiScoreRecord> {
    const pool = getPostgresPool();
    const id = crypto.randomUUID();
    const res = await pool.query(
      `INSERT INTO ai_scores (
        id, application_id, score_total, breakdown_json, strengths_json,
        missing_skills_json, evidence_quotes_json, recommendation,
        model_version, pii_redacted, scored_by
      ) VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7::jsonb,$8,$9,$10,$11)
      RETURNING *`,
      [
        id,
        input.applicationId,
        Math.max(0, Math.min(100, Math.round(input.scoreTotal))),
        JSON.stringify(input.breakdown),
        JSON.stringify(input.strengths),
        JSON.stringify(input.missingSkills),
        JSON.stringify(input.evidenceQuotes),
        input.recommendation,
        input.modelVersion,
        input.piiRedacted,
        input.scoredBy,
      ]
    );
    await this.logAudit(
      "system",
      "application.scored",
      "application",
      input.applicationId,
      `Score ${input.scoreTotal}/100 via ${input.scoredBy} (${input.modelVersion})`
    );
    return mapScore(res.rows[0]);
  },

  // ---------------- CALL LOGS ----------------
  async listCallLogs(candidateId?: string): Promise<CallLogRecord[]> {
    const pool = getPostgresPool();
    const res = candidateId
      ? await pool.query(
          `SELECT cl.*, c.full_name AS candidate_name, j.title AS job_title
           FROM call_logs cl
           JOIN candidates c ON c.id = cl.candidate_id
           JOIN applications a ON a.id = cl.application_id
           JOIN jobs j ON j.id = a.job_id
           WHERE cl.candidate_id = $1
           ORDER BY cl.started_at DESC`,
          [candidateId]
        )
      : await pool.query(
          `SELECT cl.*, c.full_name AS candidate_name, j.title AS job_title
           FROM call_logs cl
           JOIN candidates c ON c.id = cl.candidate_id
           JOIN applications a ON a.id = cl.application_id
           JOIN jobs j ON j.id = a.job_id
           ORDER BY cl.started_at DESC`
        );
    return res.rows.map(mapCallLog);
  },

  async recordCallLog(
    input: Omit<CallLogRecord, "id" | "candidateName" | "jobTitle">
  ): Promise<CallLogRecord> {
    const pool = getPostgresPool();
    const client = await pool.connect();
    const id = crypto.randomUUID();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO call_logs (
          id, application_id, candidate_id, provider_call_sid, provider, is_test,
          phone_masked, attempt_no, consent_verified, outcome, blocked_reason,
          opt_out_flag, human_callback_flag, duration_sec, transcript, summary,
          recording_url, next_action, started_at, ended_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
        [
          id,
          input.applicationId,
          input.candidateId,
          input.providerCallSid,
          input.provider,
          input.isTest,
          input.phoneMasked,
          input.attemptNo,
          input.consentVerified,
          input.outcome,
          input.blockedReason,
          input.optOutFlag,
          input.humanCallbackFlag,
          input.durationSec,
          input.transcript,
          input.summary,
          input.recordingUrl,
          input.nextAction,
          input.startedAt || new Date().toISOString(),
          input.endedAt,
        ]
      );

      if (input.optOutFlag || input.outcome === "Opted Out") {
        await client.query(
          `UPDATE candidates SET do_not_call = true, consent_status = 'Revoked', opt_out_at = now(), updated_at = now()
           WHERE id = $1`,
          [input.candidateId]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    await this.logAudit(
      input.isTest ? "calling-test" : "calling-engine",
      input.optOutFlag ? "call.opted_out" : `call.${input.outcome.toLowerCase().replace(/\s+/g, "_")}`,
      "call",
      id,
      `${input.provider} (${input.isTest ? "TEST" : "LIVE"}) • ${input.outcome}`
    );

    const res = await pool.query(
      `SELECT cl.*, c.full_name AS candidate_name, j.title AS job_title
       FROM call_logs cl
       JOIN candidates c ON c.id = cl.candidate_id
       JOIN applications a ON a.id = cl.application_id
       JOIN jobs j ON j.id = a.job_id
       WHERE cl.id = $1`,
      [id]
    );
    return mapCallLog(res.rows[0]);
  },

  async upsertCallStatusBySid(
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
  ): Promise<CallLogRecord | null> {
    const pool = getPostgresPool();
    const existingRes = await pool.query(
      `SELECT * FROM call_logs WHERE provider_call_sid = $1`,
      [providerCallSid]
    );
    const existing = existingRes.rows[0];
    if (!existing) return null;

    const optOut = Boolean(patch.optOutFlag || patch.outcome === "Opted Out");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `UPDATE call_logs SET
          outcome=CASE WHEN opt_out_flag THEN 'Opted Out' WHEN human_callback_flag AND $1::text = 'Answered' THEN 'Callback Requested' ELSE $1::text END,
          duration_sec=COALESCE($2, duration_sec),
          transcript=CASE WHEN $3 != '' THEN $3 ELSE transcript END,
          summary=CASE WHEN $4 != '' THEN $4 ELSE summary END,
          recording_url=COALESCE($5, recording_url),
          opt_out_flag=CASE WHEN $6 THEN true ELSE opt_out_flag END,
          human_callback_flag=CASE WHEN $7 THEN true ELSE human_callback_flag END,
          next_action=CASE WHEN $8 != '' THEN $8 ELSE next_action END,
          ended_at=now()
         WHERE provider_call_sid=$9`,
        [
          patch.outcome,
          patch.durationSec ?? null,
          patch.transcript ?? "",
          patch.summary ?? "",
          patch.recordingUrl ?? null,
          optOut,
          Boolean(patch.humanCallbackFlag),
          patch.nextAction ?? "",
          providerCallSid,
        ]
      );
      if (optOut) {
        await client.query(
          `UPDATE candidates SET do_not_call = true, consent_status = 'Revoked', opt_out_at = now(), updated_at = now()
           WHERE id = $1`,
          [String(existing.candidate_id)]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    await this.logAudit(
      "webhook",
      optOut ? "call.webhook_opted_out" : "call.webhook_updated",
      "call",
      String(existing.id),
      `SID=${providerCallSid} outcome=${patch.outcome}`
    );

    const res = await pool.query(
      `SELECT cl.*, c.full_name AS candidate_name, j.title AS job_title
       FROM call_logs cl
       JOIN candidates c ON c.id = cl.candidate_id
       JOIN applications a ON a.id = cl.application_id
       JOIN jobs j ON j.id = a.job_id
       WHERE cl.provider_call_sid = $1`,
      [providerCallSid]
    );
    return mapCallLog(res.rows[0]);
  },

  // ---------------- INTERVIEWS ----------------
  async listInterviews(): Promise<InterviewRecord[]> {
    const res = await getPostgresPool().query(
      `SELECT i.*, c.full_name AS candidate_name, c.email AS candidate_email,
              c.phone_e164 AS candidate_phone, j.title AS job_title
       FROM interviews i
       JOIN candidates c ON c.id = i.candidate_id
       JOIN jobs j ON j.id = i.job_id
       ORDER BY i.scheduled_at ASC`
    );
    return res.rows.map(mapInterview);
  },

  async createInterview(input: {
    applicationId: string;
    scheduledAt: string;
    timezone: string;
    mode: InterviewRecord["mode"];
    venueOrLink: string;
    interviewer: string;
    status: InterviewRecord["status"];
    confirmationSent: boolean;
    notes: string;
  }): Promise<InterviewRecord | null> {
    const app = await this.getApplication(input.applicationId);
    if (!app) return null;
    const id = crypto.randomUUID();
    await getPostgresPool().query(
      `INSERT INTO interviews (
        id, application_id, candidate_id, job_id, scheduled_at, timezone,
        mode, venue_or_link, interviewer, status, confirmation_sent, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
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
        input.confirmationSent,
        input.notes,
      ]
    );
    await this.logAudit(
      "hr-admin",
      "interview.scheduled",
      "interview",
      id,
      `${app.candidate?.fullName ?? "Candidate"} — ${app.jobTitle}`
    );
    return (await this.listInterviews()).find((i) => i.id === id) ?? null;
  },

  async updateInterview(
    id: string,
    patch: Partial<InterviewRecord>
  ): Promise<InterviewRecord | null> {
    const existing = (await this.listInterviews()).find((i) => i.id === id);
    if (!existing) return null;
    const nextStatus = patch.status ?? existing.status;
    const ackAt =
      patch.acknowledgedAt !== undefined
        ? patch.acknowledgedAt
        : nextStatus === "Scheduled" && !existing.acknowledgedAt
          ? new Date().toISOString()
          : existing.acknowledgedAt;

    await getPostgresPool().query(
      `UPDATE interviews SET
        scheduled_at=$1, timezone=$2, mode=$3, venue_or_link=$4,
        interviewer=$5, status=$6, confirmation_sent=$7, acknowledged_at=$8,
        notes=$9, updated_at=now()
       WHERE id=$10`,
      [
        patch.scheduledAt ?? existing.scheduledAt,
        patch.timezone ?? existing.timezone,
        patch.mode ?? existing.mode,
        patch.venueOrLink ?? existing.venueOrLink,
        patch.interviewer ?? existing.interviewer,
        nextStatus,
        patch.confirmationSent !== undefined ? patch.confirmationSent : existing.confirmationSent,
        ackAt,
        patch.notes ?? existing.notes,
        id,
      ]
    );
    await this.logAudit("hr-admin", "interview.updated", "interview", id, `Status=${nextStatus}`);
    return (await this.listInterviews()).find((i) => i.id === id) ?? null;
  },

  async deleteInterview(id: string): Promise<boolean> {
    const res = await getPostgresPool().query(`DELETE FROM interviews WHERE id = $1`, [id]);
    if ((res.rowCount ?? 0) > 0) {
      await this.logAudit("hr-admin", "interview.deleted", "interview", id, "Removed interview slot");
      return true;
    }
    return false;
  },

  // ---------------- DASHBOARD ----------------
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const [jobs, apps, calls, interviews, candStats, recentAudit] = await Promise.all([
      this.listJobs(),
      this.listApplications(),
      this.listCallLogs(),
      this.listInterviews(),
      getPostgresPool().query(
        `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(CASE WHEN do_not_call THEN 1 ELSE 0 END), 0)::int AS dnc FROM candidates`
      ),
      this.listAuditLogs(12),
    ]);

    const totalCandidates = Number(candStats.rows[0]?.cnt ?? 0);
    const optOutCount = Number(candStats.rows[0]?.dnc ?? 0);

    const categoryCounts: Record<string, number> = {};
    for (const a of apps) categoryCounts[a.category] = (categoryCounts[a.category] ?? 0) + 1;

    const callOutcomeCounts: Record<string, number> = {};
    for (const c of calls) callOutcomeCounts[c.outcome] = (callOutcomeCounts[c.outcome] ?? 0) + 1;

    const interviewStatusCounts: Record<string, number> = {};
    for (const i of interviews) {
      interviewStatusCounts[i.status] = (interviewStatusCounts[i.status] ?? 0) + 1;
    }

    const shortlisted = apps.filter((a) => a.shortlistStatus === "Shortlisted");
    const callsCompleted = calls.filter((c) => !["Blocked", "Initiated"].includes(c.outcome)).length;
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
      databaseEngine: "postgresql",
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
      interviewsConfirmed: interviews.filter(
        (i) => i.status === "Scheduled" || i.status === "Completed"
      ).length,
      categoryCounts,
      callOutcomeCounts,
      interviewStatusCounts,
      conversionRates: {
        shortlistRate: roundPct(shortlisted.length, apps.length),
        connectRate: roundPct(answeredCalls, validAttempts),
        interestRate: roundPct(interestedCalls, answeredCalls),
        interviewRate: roundPct(interviews.length, shortlisted.length),
      },
      recentAudit,
    };
  },
};
