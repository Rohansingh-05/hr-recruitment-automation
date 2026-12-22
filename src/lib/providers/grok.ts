import { z } from "zod";
import { getComplianceConfig, redactPiiForAi } from "../compliance";
import type {
  AiScoreRecord,
  ApplicationRecord,
  JobRecord,
  ScoreBreakdown,
} from "../types";

const grokScoreSchema = z.object({
  breakdown: z.object({
    skillsMatch: z.number().min(0).max(40),
    experienceFit: z.number().min(0).max(25),
    educationCerts: z.number().min(0).max(10),
    roleLocationSalaryFit: z.number().min(0).max(15),
    profileCompleteness: z.number().min(0).max(10),
  }),
  strengths: z.array(z.string()).max(8),
  missingSkills: z.array(z.string()).max(10),
  evidenceQuotes: z.array(z.string()).max(6),
  recommendation: z.enum(["Shortlist", "Hold", "Reject", "Manual Review"]),
});

/**
 * Deterministic local rubric scorer (zero third-party data transfer).
 * Used when ALLOW_THIRD_PARTY_AI=false or GROK_API_KEY is unset.
 */
export function scoreLocallyAgainstRubric(
  job: JobRecord,
  app: ApplicationRecord
): Omit<AiScoreRecord, "id" | "createdAt"> {
  const candidate = app.candidate;
  const resumeText = (app.resumeText ?? "").toLowerCase();
  const candSkills = (candidate?.skills ?? []).map((s) => s.toLowerCase());

  const mustHave = job.mustHaveSkills.length > 0 ? job.mustHaveSkills : job.keywords;
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const skill of mustHave) {
    const s = skill.trim().toLowerCase();
    if (!s) continue;
    const found = candSkills.some((cs) => cs.includes(s) || s.includes(cs)) || resumeText.includes(s);
    if (found) matchedSkills.push(skill);
    else missingSkills.push(skill);
  }

  const skillsRatio = mustHave.length > 0 ? matchedSkills.length / mustHave.length : 0.5;
  const skillsMatch = Math.round(skillsRatio * 40);

  // Experience fit (0–25)
  const exp = candidate?.experienceYears;
  let experienceFit = 10;
  if (exp === null || exp === undefined) {
    experienceFit = 8;
  } else if (exp >= job.experienceMin && exp <= job.experienceMax) {
    experienceFit = 25;
  } else if (exp < job.experienceMin) {
    const diff = job.experienceMin - exp;
    experienceFit = Math.max(4, Math.round(25 - diff * 6));
  } else {
    const diff = exp - job.experienceMax;
    experienceFit = Math.max(12, Math.round(25 - diff * 2));
  }

  // Education (0–10)
  const hasEdu = Boolean(candidate?.education?.trim());
  const educationCerts = hasEdu ? 8 : 3;

  // Location / Role / Salary fit (0–15)
  const jobLoc = job.location.toLowerCase();
  const candLoc = (candidate?.location ?? "").toLowerCase();
  let roleLocationSalaryFit = 8;
  if (job.workMode === "Remote") {
    roleLocationSalaryFit = 15;
  } else if (candLoc && (jobLoc.includes(candLoc) || candLoc.includes(jobLoc))) {
    roleLocationSalaryFit = 14;
  } else if (candLoc) {
    roleLocationSalaryFit = 7;
  }

  // Completeness (0–10)
  let completeness = 0;
  if (candidate?.email) completeness += 3;
  if (candidate?.phoneE164) completeness += 3;
  if (app.resumeText && app.resumeText.length > 80) completeness += 4;
  const profileCompleteness = Math.min(10, completeness);

  const breakdown: ScoreBreakdown = {
    skillsMatch,
    experienceFit,
    educationCerts,
    roleLocationSalaryFit,
    profileCompleteness,
  };
  const scoreTotal = Math.min(
    100,
    skillsMatch + experienceFit + educationCerts + roleLocationSalaryFit + profileCompleteness
  );

  const strengths: string[] = [];
  if (matchedSkills.length > 0) strengths.push(`Matches required skills: ${matchedSkills.slice(0, 5).join(", ")}`);
  if (exp !== null && exp !== undefined && exp >= job.experienceMin && exp <= job.experienceMax) {
    strengths.push(`Experience (${exp} yrs) fits target range (${job.experienceMin}–${job.experienceMax} yrs)`);
  }
  if (job.workMode === "Remote" || (candLoc && jobLoc.includes(candLoc))) {
    strengths.push("Strong location / work-mode alignment");
  }

  const recommendation: AiScoreRecord["recommendation"] =
    !app.resumeText && !candidate?.phoneE164
      ? "Manual Review"
      : scoreTotal >= 75
        ? "Shortlist"
        : scoreTotal >= 50
          ? "Hold"
          : "Reject";

  return {
    applicationId: app.id,
    scoreTotal,
    breakdown,
    strengths,
    missingSkills,
    evidenceQuotes: matchedSkills.map((s) => `Matched skill/keyword: ${s}`).slice(0, 4),
    recommendation,
    modelVersion: "local-rubric-v1 (no external PII upload)",
    piiRedacted: true,
    scoredBy: "local-rubric",
  };
}

/**
 * Scores a candidate via xAI Grok API (OpenAI-compatible) ONLY when:
 * 1) ALLOW_THIRD_PARTY_AI=true (org approval granted)
 * 2) GROK_API_KEY is configured
 * Direct PII (name, email, phone) is redacted BEFORE sending.
 */
export async function scoreCandidateWithGrok(
  job: JobRecord,
  app: ApplicationRecord,
  useExternalAi: boolean
): Promise<Omit<AiScoreRecord, "id" | "createdAt">> {
  const cfg = getComplianceConfig();
  if (!useExternalAi || !cfg.allowThirdPartyAi || !cfg.hasGrokKey) {
    return scoreLocallyAgainstRubric(job, app);
  }

  const baseUrl = (process.env.GROK_BASE_URL || "https://api.x.ai/v1").replace(/\/$/, "");
  const model = process.env.GROK_MODEL || "grok-3-mini";

  const redactedResume = redactPiiForAi(
    app.resumeText ||
      `Skills: ${(app.candidate?.skills ?? []).join(", ")}\nExperience: ${app.candidate?.experienceYears ?? "unknown"} yrs\nEducation: ${app.candidate?.education ?? "unknown"}\nLocation: ${app.candidate?.location ?? "unknown"}`,
    app.candidate
  ).slice(0, 12000);

  const systemPrompt = [
    "You are an objective HR recruitment evaluator.",
    "Evaluate strictly against job-related qualifications and NEVER infer or penalize protected attributes (age, gender, religion, caste, marital status).",
    "Return ONLY valid JSON matching the exact schema:",
    `{"breakdown":{"skillsMatch":0-40,"experienceFit":0-25,"educationCerts":0-10,"roleLocationSalaryFit":0-15,"profileCompleteness":0-10},"strengths":["..."],"missingSkills":["..."],"evidenceQuotes":["..."],"recommendation":"Shortlist|Hold|Reject|Manual Review"}`,
  ].join(" ");

  const userPrompt = JSON.stringify({
    job: {
      title: job.title,
      mustHaveSkills: job.mustHaveSkills,
      niceToHaveSkills: job.niceToHaveSkills,
      qualifications: job.qualifications,
      experienceRange: `${job.experienceMin}-${job.experienceMax} years`,
      location: job.location,
      workMode: job.workMode,
      salaryRange: `${job.salaryMin ?? "N/A"}-${job.salaryMax ?? "N/A"} ${job.salaryCurrency}`,
      description: job.description.slice(0, 3000),
    },
    candidateRedactedProfile: {
      location: app.candidate?.location ?? "",
      experienceYears: app.candidate?.experienceYears ?? null,
      expectedSalary: app.expectedSalary,
      availability: app.availability,
      resumeTextRedacted: redactedResume,
    },
  });

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROK_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`Grok API error (${res.status}): ${await res.text()}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Grok API returned empty content");

  const parsed = grokScoreSchema.parse(JSON.parse(content));
  const b = parsed.breakdown;
  const total = Math.round(
    b.skillsMatch +
      b.experienceFit +
      b.educationCerts +
      b.roleLocationSalaryFit +
      b.profileCompleteness
  );

  return {
    applicationId: app.id,
    scoreTotal: Math.max(0, Math.min(100, total)),
    breakdown: b,
    strengths: parsed.strengths,
    missingSkills: parsed.missingSkills,
    evidenceQuotes: parsed.evidenceQuotes,
    recommendation: parsed.recommendation,
    modelVersion: model,
    piiRedacted: true,
    scoredBy: "grok-api",
  };
}
