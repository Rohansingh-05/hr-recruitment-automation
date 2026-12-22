import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractTextFromResume, parseResumeText } from "@/lib/resume-parser";
import {
  normalizeEmail,
  normalizeIndianPhone,
  parseCommaList,
} from "@/lib/validation";
import { APPLICANT_CATEGORIES, CONSENT_STATUSES } from "@/lib/types";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const jobId = String(form.get("jobId") ?? "").trim();
    const job = await db.getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: "Select a valid job posting first." }, { status: 400 });
    }

    const file = form.get("resume");
    let resumeFilename: string | null = null;
    let resumePath: string | null = null;
    let resumeText = "";
    let warnings: string[] = [];

    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Resume file exceeds 10 MB limit." },
          { status: 400 }
        );
      }
      const ext = path.extname(file.name).toLowerCase();
      if (![".pdf", ".docx", ".txt", ".md"].includes(ext)) {
        return NextResponse.json(
          { error: "Unsupported file type. Upload PDF, DOCX, or TXT." },
          { status: 400 }
        );
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const extracted = await extractTextFromResume(buf, file.name);
      resumeText = extracted.text;
      warnings = extracted.warnings;

      // Save file privately outside /public (never publicly served)
      const safeName = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const uploadDir = path.resolve(process.cwd(), "./uploads");
      fs.mkdirSync(uploadDir, { recursive: true });
      const targetPath = path.join(uploadDir, safeName);
      fs.writeFileSync(targetPath, buf);
      resumeFilename = file.name;
      resumePath = targetPath;
    }

    const manualText = String(form.get("resumeText") ?? "").trim();
    if (!resumeText && manualText) {
      resumeText = manualText;
    }

    const parsedResume = resumeText ? parseResumeText(resumeText, warnings) : null;

    const fullName =
      String(form.get("fullName") ?? "").trim() ||
      parsedResume?.extractedName ||
      "Unnamed Applicant";
    const emailInput =
      String(form.get("email") ?? "").trim() || parsedResume?.extractedEmail || "";
    const phoneInput =
      String(form.get("phone") ?? "").trim() || parsedResume?.extractedPhone || "";

    const email = normalizeEmail(emailInput);
    const phoneCheck = normalizeIndianPhone(phoneInput);
    if (phoneInput && !phoneCheck.isValid) {
      warnings.push(phoneCheck.reason ?? "Invalid Indian mobile number format");
    }

    const skills = parseCommaList([
      ...parseCommaList(String(form.get("skills") ?? "")),
      ...(parsedResume?.extractedSkills ?? []),
    ]);

    const expRaw = String(form.get("experienceYears") ?? "").trim();
    const experienceYears =
      expRaw !== "" && Number.isFinite(Number(expRaw))
        ? Number(expRaw)
        : parsedResume?.extractedExperienceYears ?? null;

    const categoryRaw = String(form.get("category") ?? "").trim();
    const category = (APPLICANT_CATEGORIES as readonly string[]).includes(categoryRaw)
      ? (categoryRaw as (typeof APPLICANT_CATEGORIES)[number])
      : undefined;

    const consentRaw = String(form.get("consentStatus") ?? "Pending").trim();
    const consentStatus = (CONSENT_STATUSES as readonly string[]).includes(consentRaw)
      ? (consentRaw as (typeof CONSENT_STATUSES)[number])
      : "Pending";

    const result = await db.upsertCandidateWithApplication({
      jobId,
      fullName,
      email,
      phoneRaw: phoneCheck.raw,
      phoneE164: phoneCheck.e164,
      location: String(form.get("location") ?? "").trim(),
      experienceYears,
      skills,
      education:
        String(form.get("education") ?? "").trim() ||
        parsedResume?.extractedEducation ||
        "",
      source: String(form.get("source") ?? "Indeed").trim() || "Indeed",
      resumeFilename,
      resumePath,
      resumeText: resumeText || null,
      parsedJson: parsedResume,
      expectedSalary: String(form.get("expectedSalary") ?? "").trim(),
      availability: String(form.get("availability") ?? "").trim(),
      category,
      categoryReason: String(form.get("categoryReason") ?? "").trim(),
      consentStatus,
      consentNote: String(form.get("consentNote") ?? "").trim(),
    });

    return NextResponse.json(
      {
        ...result,
        warnings,
        phoneValidation: phoneCheck,
      },
      { status: result.duplicateApplication ? 200 : 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process resume upload" },
      { status: 500 }
    );
  }
}
