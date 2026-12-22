import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getComplianceConfig } from "@/lib/compliance";
import { scoreCandidateWithGrok } from "@/lib/providers/grok";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const app = await db.getApplication(id);
    if (!app) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }
    const job = await db.getJob(app.jobId);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const body = (await req.json().catch(() => ({}))) as { useExternalAi?: boolean };
    const cfg = getComplianceConfig();
    const requestedExternal = Boolean(body.useExternalAi);

    if (requestedExternal && !cfg.allowThirdPartyAi) {
      return NextResponse.json(
        {
          error:
            "Third-party AI upload is blocked by compliance gate (ALLOW_THIRD_PARTY_AI=false). Obtain organization approval before sending candidate data to Grok API, or run Local Rubric Scoring.",
        },
        { status: 403 }
      );
    }

    const scored = await scoreCandidateWithGrok(job, app, requestedExternal);
    const saved = await db.saveAiScore(scored);

    return NextResponse.json({
      score: saved,
      notice:
        saved.scoredBy === "local-rubric"
          ? "Scored locally with zero external PII upload."
          : "Scored via Grok API with direct PII redacted.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Scoring failed" },
      { status: 500 }
    );
  }
}
