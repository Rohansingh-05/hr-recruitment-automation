import type { ParsedResume } from "./types";

const KNOWN_SKILLS = [
  "JavaScript",
  "TypeScript",
  "React",
  "Next.js",
  "Node.js",
  "Express",
  "Python",
  "Django",
  "FastAPI",
  "Flask",
  "Java",
  "Spring Boot",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "HTML",
  "CSS",
  "Tailwind",
  "AWS",
  "Azure",
  "GCP",
  "Docker",
  "Kubernetes",
  "Git",
  "REST API",
  "GraphQL",
  "n8n",
  "Zapier",
  "Twilio",
  "ElevenLabs",
  "Excel",
  "Power BI",
  "Tableau",
  "Recruitment",
  "Talent Acquisition",
  "HR Operations",
  "ATS",
  "Indeed",
  "LinkedIn Recruiter",
  "Payroll",
  "Onboarding",
  "Screening",
  "Sourcing",
  "Communication",
  "Sales",
  "CRM",
  "Salesforce",
  "HubSpot",
  "Customer Support",
  "Digital Marketing",
  "SEO",
  "SEM",
  "Accounting",
  "Tally",
  "GST",
  "Data Analysis",
  "Machine Learning",
  "NLP",
  "LLM",
];

const EDUCATION_REGEX =
  /\b(B\.?Tech|M\.?Tech|B\.?E\.?|M\.?E\.?|BCA|MCA|BBA|MBA|B\.?Sc|M\.?Sc|B\.?Com|M\.?Com|Bachelor(?:'s)?|Master(?:'s)?|Ph\.?D|Diploma)\b[^\n,;]{0,60}/gi;

const EXPERIENCE_REGEX =
  /(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:total\s+|relevant\s+|professional\s+)?(?:experience|exp)?/gi;

export async function extractTextFromResume(
  buffer: Buffer,
  filename: string
): Promise<{ text: string; warnings: string[] }> {
  const lower = filename.toLowerCase();
  const warnings: string[] = [];

  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return { text: buffer.toString("utf8"), warnings };
  }

  if (lower.endsWith(".pdf")) {
    try {
      // Load library entrypoint directly to avoid pdf-parse's debug sample-file check
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const pdfParse = require("pdf-parse/lib/pdf-parse.js") as (
        data: Buffer
      ) => Promise<{ text: string }>;
      const res = await pdfParse(buffer);
      const text = (res.text ?? "").trim();
      if (!text || text.length < 20) {
        warnings.push(
          "PDF contained very little selectable text — it may be a scanned image requiring OCR."
        );
      }
      return { text, warnings };
    } catch (err) {
      warnings.push(
        `PDF extraction failed: ${err instanceof Error ? err.message : "Unknown error"}`
      );
      return { text: "", warnings };
    }
  }

  if (lower.endsWith(".docx")) {
    try {
      const mammoth = await import("mammoth");
      const res = await mammoth.extractRawText({ buffer });
      const text = (res.value ?? "").trim();
      if (!text) warnings.push("DOCX contained no extractable text.");
      return { text, warnings };
    } catch (err) {
      warnings.push(
        `DOCX extraction failed: ${err instanceof Error ? err.message : "Unknown error"}`
      );
      return { text: "", warnings };
    }
  }

  warnings.push("Unsupported file format. Supported formats: PDF, DOCX, TXT.");
  return { text: "", warnings };
}

export function parseResumeText(text: string, initialWarnings: string[] = []): ParsedResume {
  const warnings = [...initialWarnings];
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch =
    text.match(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/) ||
    text.match(/(?:\+?91[\s-]?)?[6-9]\d{9}\b/);

  // Heuristic for name: first short non-header line without email/phone/URL
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  let extractedName: string | null = null;
  for (const line of lines.slice(0, 6)) {
    if (
      line.length >= 2 &&
      line.length <= 50 &&
      !/@|http|www\.|\d{5}|resume|curriculum vitae|\bcv\b/i.test(line) &&
      /^[A-Za-z][A-Za-z .'-]+$/.test(line)
    ) {
      extractedName = line;
      break;
    }
  }

  // Skills extraction against dictionary (case-insensitive word match)
  const lower = text.toLowerCase();
  const extractedSkills: string[] = [];
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    if (re.test(lower)) {
      extractedSkills.push(skill);
    }
  }

  // Education extraction
  const eduMatches = text.match(EDUCATION_REGEX);
  const extractedEducation = eduMatches
    ? Array.from(new Set(eduMatches.map((e) => e.trim()))).slice(0, 2).join(" | ")
    : null;

  // Experience years (max plausible explicit claim <= 45)
  let extractedExperienceYears: number | null = null;
  let m: RegExpExecArray | null;
  EXPERIENCE_REGEX.lastIndex = 0;
  while ((m = EXPERIENCE_REGEX.exec(text)) !== null) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 45) {
      if (extractedExperienceYears === null || val > extractedExperienceYears) {
        extractedExperienceYears = val;
      }
    }
  }

  if (!emailMatch) warnings.push("No email address detected in resume text.");
  if (!phoneMatch) warnings.push("No Indian mobile number detected in resume text.");
  if (extractedSkills.length === 0) {
    warnings.push("No matching dictionary skills detected — verify skills manually.");
  }

  return {
    rawTextLength: text.length,
    extractedName,
    extractedEmail: emailMatch ? emailMatch[0].toLowerCase() : null,
    extractedPhone: phoneMatch ? phoneMatch[0].trim() : null,
    extractedSkills,
    extractedEducation,
    extractedExperienceYears,
    warnings,
  };
}
