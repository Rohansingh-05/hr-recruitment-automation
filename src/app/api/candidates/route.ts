import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const applications = await db.listApplications({
    jobId: sp.get("jobId") || undefined,
    category: sp.get("category") || undefined,
    shortlistStatus: sp.get("shortlistStatus") || undefined,
    search: sp.get("search") || undefined,
  });

  // Return category-wise summary counts matching Task 2 output requirement
  const categorySummary: Record<string, number> = {};
  for (const app of applications) {
    categorySummary[app.category] = (categorySummary[app.category] ?? 0) + 1;
  }

  return NextResponse.json({
    applications,
    total: applications.length,
    categorySummary,
  });
}
