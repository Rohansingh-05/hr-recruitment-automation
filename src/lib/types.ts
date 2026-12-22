// Shared domain types & exact ITECHSERV Task Assignment status enums

export const JOB_STATUSES = [
  "Draft",
  "Approved",
  "Live",
  "Paused",
  "Closed",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const EMPLOYMENT_TYPES = [
  "Full-time",
  "Part-time",
  "Contract",
  "Internship",
] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const WORK_MODES = ["Onsite", "Hybrid", "Remote"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

// Task 2: Exact Applicant Categories
export const APPLICANT_CATEGORIES = [
  "Unreviewed",
  "Relevant/Suitable",
  "Partially Relevant",
  "Not Relevant",
  "Experienced",
  "Fresher",
  "Incomplete Profile",
] as const;
export type ApplicantCategory = (typeof APPLICANT_CATEGORIES)[number];

// Task 3: Exact Shortlist Statuses
export const SHORTLIST_STATUSES = [
  "Pending",
  "Shortlisted",
  "On Hold",
  "Not Shortlisted",
] as const;
export type ShortlistStatus = (typeof SHORTLIST_STATUSES)[number];

export const PRIORITIES = ["High", "Medium", "Low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CONSENT_STATUSES = ["Pending", "Granted", "Revoked"] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

// Task 4: Exact Call Outcomes
export const CALL_OUTCOMES = [
  "Blocked",
  "Initiated",
  "Answered",
  "No Answer",
  "Busy",
  "Invalid Number",
  "Callback Requested",
  "Interested",
  "Not Interested",
  "Opted Out",
  "Failed",
] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

// Task 5: Exact Interview Statuses
export const INTERVIEW_STATUSES = [
  "Scheduled",
  "Confirmation Pending",
  "Rescheduled",
  "No Response",
  "Declined",
  "Completed",
] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const INTERVIEW_MODES = ["Video", "In-person", "Phone"] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];

export interface JobRecord {
  id: string;
  jobCode: string;
  title: string;
  department: string;
  description: string;
  responsibilities: string;
  mustHaveSkills: string[];
  niceToHaveSkills: string[];
  qualifications: string;
  experienceMin: number;
  experienceMax: number;
  location: string;
  workMode: WorkMode;
  employmentType: EmploymentType;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  keywords: string[];
  sourcePortal: string;
  indeedUrl: string;
  indeedRefId: string;
  status: JobStatus;
  postedAt: string | null;
  owner: string;
  createdAt: string;
  updatedAt: string;
  applicationCount?: number;
}

export interface CandidateRecord {
  id: string;
  fullName: string;
  email: string | null;
  phoneRaw: string | null;
  phoneE164: string | null;
  location: string;
  experienceYears: number | null;
  skills: string[];
  education: string;
  consentStatus: ConsentStatus;
  consentNote: string;
  consentAt: string | null;
  doNotCall: boolean;
  optOutAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ParsedResume {
  rawTextLength: number;
  extractedName: string | null;
  extractedEmail: string | null;
  extractedPhone: string | null;
  extractedSkills: string[];
  extractedEducation: string | null;
  extractedExperienceYears: number | null;
  warnings: string[];
}

export interface ScoreBreakdown {
  skillsMatch: number; // 0-40
  experienceFit: number; // 0-25
  educationCerts: number; // 0-10
  roleLocationSalaryFit: number; // 0-15
  profileCompleteness: number; // 0-10
}

export interface AiScoreRecord {
  id: string;
  applicationId: string;
  scoreTotal: number; // 0-100
  breakdown: ScoreBreakdown;
  strengths: string[];
  missingSkills: string[];
  evidenceQuotes: string[];
  recommendation: "Shortlist" | "Hold" | "Reject" | "Manual Review";
  modelVersion: string;
  piiRedacted: boolean;
  scoredBy: "grok-api" | "local-rubric";
  createdAt: string;
}

export interface ApplicationRecord {
  id: string;
  jobId: string;
  candidateId: string;
  source: string;
  resumeFilename: string | null;
  resumePath: string | null;
  resumeText: string | null;
  parsedJson: ParsedResume | null;
  category: ApplicantCategory;
  categoryReason: string;
  shortlistStatus: ShortlistStatus;
  shortlistPriority: Priority | null;
  screeningRemarks: string;
  expectedSalary: string;
  availability: string;
  applicationDate: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields for UI convenience
  jobTitle?: string;
  jobCode?: string;
  candidate?: CandidateRecord;
  latestScore?: AiScoreRecord | null;
  callCount?: number;
  lastCallOutcome?: CallOutcome | null;
}

export interface CallLogRecord {
  id: string;
  applicationId: string;
  candidateId: string;
  providerCallSid: string | null;
  provider: "twilio-elevenlabs" | "dry-run" | "compliance-gate";
  isTest: boolean;
  phoneMasked: string;
  attemptNo: number;
  consentVerified: boolean;
  outcome: CallOutcome;
  blockedReason: string | null;
  optOutFlag: boolean;
  humanCallbackFlag: boolean;
  durationSec: number;
  transcript: string;
  summary: string;
  recordingUrl: string | null;
  nextAction: string;
  startedAt: string;
  endedAt: string | null;
  // Joined
  candidateName?: string;
  jobTitle?: string;
}

export interface InterviewRecord {
  id: string;
  applicationId: string;
  candidateId: string;
  jobId: string;
  scheduledAt: string;
  timezone: string;
  mode: InterviewMode;
  venueOrLink: string;
  interviewer: string;
  status: InterviewStatus;
  confirmationSent: boolean;
  acknowledgedAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  // Joined
  candidateName?: string;
  candidateEmail?: string | null;
  candidatePhone?: string | null;
  jobTitle?: string;
}

export interface AuditLogRecord {
  id: string;
  actor: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface ComplianceCheckResult {
  name: string;
  passed: boolean;
  reason: string;
}

export interface PreflightReport {
  allowedToCallLive: boolean;
  allowedToTestDryRun: boolean;
  isApprovedTestNumber: boolean;
  phoneE164: string | null;
  attemptCount: number;
  maxAttempts: number;
  istHour: number;
  istFormatted: string;
  checks: ComplianceCheckResult[];
  blockedReasons: string[];
}

export interface DashboardMetrics {
  databaseEngine: "sqlite" | "postgresql";
  activeJobs: number;
  totalJobs: number;
  liveIndeedJobs: number;
  totalCandidates: number;
  totalApplications: number;
  pendingScreening: number;
  aiScoredCandidates: number;
  shortlistedCandidates: number;
  onHoldCandidates: number;
  notShortlistedCandidates: number;
  callsCompleted: number;
  callsPending: number;
  callsBlocked: number;
  optOutCount: number;
  interviewsScheduled: number;
  interviewsConfirmed: number;
  categoryCounts: Record<string, number>;
  callOutcomeCounts: Record<string, number>;
  interviewStatusCounts: Record<string, number>;
  conversionRates: {
    shortlistRate: number;
    connectRate: number;
    interestRate: number;
    interviewRate: number;
  };
  recentAudit: AuditLogRecord[];
}
