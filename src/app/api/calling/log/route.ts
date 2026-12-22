import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const candidateId = req.nextUrl.searchParams.get("candidateId") || undefined;
  return NextResponse.json({ calls: await db.listCallLogs(candidateId) });
}
