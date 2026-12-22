import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parseCsv } from "@/lib/csv";
import {
  normalizeEmail,
  normalizeIndianPhone,
  parseCommaList,
} from "@/lib/validation";

function pickField(row: Record<string, string>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const found = keys.find(
      (k) => k.toLowerCase().replace(/[^a-z0-9]/g, "") === alias.toLowerCase().replace(/[^a-z0-9]/g, "")
    );
    if (found && row[found]) return row[found].trim();
  }
  return "";
}

/**
 * Imports official Indeed Employer CSV exports (or permitted HR spreadsheets).
 * Zero scraping or bots. Deduplicates candidates into one consolidated record.
 */
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const jobId = String(form.get("jobId") ?? "").trim();
    const job = await db.getJob(jobId);
    if (!job) {
      return NextResponse.json({ error: "Select a valid job posting first." }, { status: 400 });
    }

    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Upload a valid CSV file." }, { status: 400 });
    }

    const content = await file.text();
    const { rows } = parseCsv(content);
    if (rows.length === 0) {
      return NextResponse.json({ error: "CSV contains no data rows." }, { status: 400 });
    }

    let created = 0;
    let deduplicatedCandidates = 0;
    let duplicateApplications = 0;
    let invalidPhones = 0;

    for (const row of rows) {
      const fullName =
        pickField(row, ["name", "full_name", "candidate name", "applicant name"]) ||
        "Unnamed Applicant";
      const emailRaw = pickField(row, ["email", "email address", "candidate email"]);
      const phoneInput = pickField(row, ["phone", "phone number", "mobile", "contact"]);
      const location = pickField(row, ["location", "city", "candidate location"]);
      const skillsRaw = pickField(row, ["skills", "key skills", "relevant skills"]);
      const expRaw = pickField(row, ["experience", "experience years", "years of experience", "exp"]);
      const education = pickField(row, ["education", "qualification", "degree"]);
      const expectedSalary = pickField(row, ["expected salary", "expected ctc", "salary expectation"]);
      const availability = pickField(row, ["availability", "notice period"]);
      const appDate = pickField(row, ["date", "application date", "applied date"]);
      const consentRaw = pickField(row, ["consent", "consent status"]).toLowerCase();

      const email = normalizeEmail(emailRaw);
      const phone = normalizeIndianPhone(phoneInput);
      if (phoneInput && !phone.isValid) invalidPhones++;

      const expNumMatch = expRaw.match(/\d+(?:\.\d+)?/);
      const experienceYears = expNumMatch ? Number(expNumMatch[0]) : null;
      const consentStatus = consentRaw === "granted" || consentRaw === "yes" ? "Granted" : "Pending";

      const res = await db.upsertCandidateWithApplication({
        jobId,
        fullName,
        email,
        phoneRaw: phone.raw,
        phoneE164: phone.e164,
        location,
        experienceYears,
        skills: parseCommaList(skillsRaw),
        education,
        source: "Indeed CSV Export",
        resumeFilename: null,
        resumePath: null,
        resumeText: null,
        parsedJson: null,
        expectedSalary,
        availability,
        consentStatus,
        applicationDate: appDate && !Number.isNaN(Date.parse(appDate)) ? new Date(appDate).toISOString() : undefined,
      });

      if (res.duplicateApplication) {
        duplicateApplications++;
      } else {
        created++;
      }
      if (res.deduplicatedCandidate) {
        deduplicatedCandidates++;
      }
    }

    await db.logAudit(
      "hr-admin",
      "csv.imported",
      "job",
      jobId,
      `Imported ${rows.length} rows (created=${created}, dedupCandidates=${deduplicatedCandidates}, dupApps=${duplicateApplications}, invalidPhones=${invalidPhones})`
    );

    return NextResponse.json({
      totalRows: rows.length,
      created,
      deduplicatedCandidates,
      duplicateApplications,
      invalidPhones,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "CSV import failed" },
      { status: 500 }
    );
  }
}
