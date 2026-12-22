import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createInterviewSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ interviews: await db.listInterviews() });
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = createInterviewSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const interview = await db.createInterview(parsed.data);
    if (!interview) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }
    return NextResponse.json({ interview }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to schedule interview" },
      { status: 500 }
    );
  }
}
