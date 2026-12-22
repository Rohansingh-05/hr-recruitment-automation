import { z } from "zod";
import {
  APPLICANT_CATEGORIES,
  CONSENT_STATUSES,
  EMPLOYMENT_TYPES,
  INTERVIEW_MODES,
  INTERVIEW_STATUSES,
  JOB_STATUSES,
  PRIORITIES,
  SHORTLIST_STATUSES,
  WORK_MODES,
} from "./types";

// Indian mobile numbers: 10 digits starting with 6, 7, 8, or 9 in E.164 (+91XXXXXXXXXX)
export const INDIAN_MOBILE_E164_REGEX = /^\+91[6-9]\d{9}$/;

export function normalizeIndianPhone(input: string | null | undefined): {
  raw: string | null;
  e164: string | null;
  isValid: boolean;
  reason?: string;
} {
  if (!input || !input.trim()) {
    return { raw: null, e164: null, isValid: false, reason: "Missing phone number" };
  }
  const raw = input.trim();
  const digitsOnly = raw.replace(/\D/g, "");

  let tenDigits = "";
  if (digitsOnly.length === 10) {
    tenDigits = digitsOnly;
  } else if (digitsOnly.length === 11 && digitsOnly.startsWith("0")) {
    tenDigits = digitsOnly.slice(1);
  } else if (digitsOnly.length === 12 && digitsOnly.startsWith("91")) {
    tenDigits = digitsOnly.slice(2);
  } else if (digitsOnly.length === 13 && digitsOnly.startsWith("091")) {
    tenDigits = digitsOnly.slice(3);
  } else {
    return {
      raw,
      e164: null,
      isValid: false,
      reason: `Expected 10-digit Indian mobile number (found ${digitsOnly.length} digits)`,
    };
  }

  const candidate = `+91${tenDigits}`;
  if (!INDIAN_MOBILE_E164_REGEX.test(candidate)) {
    return {
      raw,
      e164: null,
      isValid: false,
      reason: "Indian mobile numbers must start with 6, 7, 8, or 9",
    };
  }
  return { raw, e164: candidate, isValid: true };
}

export function normalizeEmail(input: string | null | undefined): string | null {
  if (!input || !input.trim()) return null;
  const cleaned = input.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned) ? cleaned : null;
}

export function maskPhone(e164OrRaw: string | null | undefined): string {
  if (!e164OrRaw) return "N/A";
  const s = e164OrRaw.trim();
  if (s.length <= 6) return "****";
  return `${s.slice(0, 5)}****${s.slice(-2)}`;
}

export function parseCommaList(input: string | string[] | null | undefined): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : input.split(/[,;\n]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export const createJobSchema = z.object({
  title: z.string().trim().min(2, "Job title is required").max(160),
  department: z.string().trim().max(100).default("General"),
  description: z.string().trim().min(10, "Job description is required (min 10 chars)"),
  responsibilities: z.string().trim().default(""),
  mustHaveSkills: z.union([z.array(z.string()), z.string()]).default([]),
  niceToHaveSkills: z.union([z.array(z.string()), z.string()]).default([]),
  qualifications: z.string().trim().default(""),
  experienceMin: z.coerce.number().min(0).max(50).default(0),
  experienceMax: z.coerce.number().min(0).max(50).default(5),
  location: z.string().trim().min(1, "Location is required").max(160),
  workMode: z.enum(WORK_MODES).default("Onsite"),
  employmentType: z.enum(EMPLOYMENT_TYPES).default("Full-time"),
  salaryMin: z.coerce.number().nonnegative().nullable().optional(),
  salaryMax: z.coerce.number().nonnegative().nullable().optional(),
  salaryCurrency: z.string().trim().max(8).default("INR"),
  keywords: z.union([z.array(z.string()), z.string()]).default([]),
  sourcePortal: z.string().trim().max(60).default("Indeed"),
  indeedUrl: z.string().trim().max(500).default(""),
  indeedRefId: z.string().trim().max(100).default(""),
  status: z.enum(JOB_STATUSES).default("Draft"),
  postedAt: z.string().trim().nullable().optional(),
  owner: z.string().trim().max(120).default("HR Team"),
});

export const updateJobSchema = createJobSchema.partial();

export const updateCandidateSchema = z.object({
  fullName: z.string().trim().min(1).max(160).optional(),
  location: z.string().trim().max(160).optional(),
  experienceYears: z.coerce.number().min(0).max(60).nullable().optional(),
  skills: z.union([z.array(z.string()), z.string()]).optional(),
  education: z.string().trim().max(300).optional(),
  consentStatus: z.enum(CONSENT_STATUSES).optional(),
  consentNote: z.string().trim().max(500).optional(),
  doNotCall: z.boolean().optional(),
  // Application-level fields if applicationId supplied
  applicationId: z.string().trim().optional(),
  category: z.enum(APPLICANT_CATEGORIES).optional(),
  categoryReason: z.string().trim().max(1000).optional(),
  shortlistStatus: z.enum(SHORTLIST_STATUSES).optional(),
  shortlistPriority: z.enum(PRIORITIES).nullable().optional(),
  screeningRemarks: z.string().trim().max(2000).optional(),
  expectedSalary: z.string().trim().max(120).optional(),
  availability: z.string().trim().max(120).optional(),
});

export const initiateCallSchema = z.object({
  applicationId: z.string().trim().min(1),
  mode: z.enum(["dry-run", "live"]).default("dry-run"),
  simulatedOutcome: z
    .enum([
      "Answered",
      "No Answer",
      "Busy",
      "Callback Requested",
      "Interested",
      "Not Interested",
      "Opted Out",
    ])
    .optional(),
  simulatedTranscript: z.string().max(4000).optional(),
  simulatedSummary: z.string().max(1000).optional(),
});

export const createInterviewSchema = z.object({
  applicationId: z.string().trim().min(1),
  scheduledAt: z.string().trim().min(1, "Interview date/time is required"),
  timezone: z.string().trim().default("Asia/Kolkata"),
  mode: z.enum(INTERVIEW_MODES).default("Video"),
  venueOrLink: z.string().trim().min(1, "Venue or meeting link is required").max(500),
  interviewer: z.string().trim().min(1, "Interviewer name is required").max(160),
  status: z.enum(INTERVIEW_STATUSES).default("Confirmation Pending"),
  confirmationSent: z.boolean().default(false),
  notes: z.string().trim().max(1000).default(""),
});

export const updateInterviewSchema = createInterviewSchema.partial().extend({
  acknowledgedAt: z.string().trim().nullable().optional(),
});
