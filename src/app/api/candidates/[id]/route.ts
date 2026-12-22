import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parseCommaList, updateCandidateSchema } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const raw = await req.json();
    const parsed = updateCandidateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const result = await db.updateCandidateAndApplication(id, {
      ...d,
      skills: d.skills !== undefined ? parseCommaList(d.skills) : undefined,
    });
    if (!result.candidate) {
      return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update candidate" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const ok = await db.deleteCandidate(id);
  if (!ok) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
