import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createJobSchema, parseCommaList } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ jobs: await db.listJobs() });
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = createJobSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const d = parsed.data;
    if (d.experienceMax < d.experienceMin) {
      return NextResponse.json(
        { error: "Max experience must be greater than or equal to min experience" },
        { status: 400 }
      );
    }

    const job = await db.createJob({
      title: d.title,
      department: d.department,
      description: d.description,
      responsibilities: d.responsibilities,
      mustHaveSkills: parseCommaList(d.mustHaveSkills),
      niceToHaveSkills: parseCommaList(d.niceToHaveSkills),
      qualifications: d.qualifications,
      experienceMin: d.experienceMin,
      experienceMax: d.experienceMax,
      location: d.location,
      workMode: d.workMode,
      employmentType: d.employmentType,
      salaryMin: d.salaryMin ?? null,
      salaryMax: d.salaryMax ?? null,
      salaryCurrency: d.salaryCurrency,
      keywords: parseCommaList(d.keywords),
      sourcePortal: d.sourcePortal,
      indeedUrl: d.indeedUrl,
      indeedRefId: d.indeedRefId,
      status: d.status,
      postedAt: d.postedAt ?? null,
      owner: d.owner,
    });

    return NextResponse.json({ job }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create job" },
      { status: 500 }
    );
  }
}
