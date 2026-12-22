import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluateCallingPreflight } from "@/lib/compliance";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const applicationId = req.nextUrl.searchParams.get("applicationId") ?? "";
  if (!applicationId) {
    return NextResponse.json({ error: "applicationId is required" }, { status: 400 });
  }
  const app = await db.getApplication(applicationId);
  if (!app || !app.candidate) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }
  const previousCalls = await db.listCallLogs(app.candidateId);
  const report = evaluateCallingPreflight(app.candidate, previousCalls);
  return NextResponse.json({ applicationId, candidateName: app.candidate.fullName, report });
}
