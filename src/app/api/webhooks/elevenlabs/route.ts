import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { CallOutcome } from "@/lib/types";

/**
 * ElevenLabs Conversational AI post-call webhook.
 * Stores transcript, summary, opt-out flag, and human-callback flag idempotently.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const secret = process.env.ELEVENLABS_WEBHOOK_SECRET;
    if (!secret) {
      return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
    }
    // Header format: t=<unix seconds>,v0=<HMAC-SHA256 of "t.body">
    const header = req.headers.get("elevenlabs-signature") ?? "";
    const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=")));
    const expected = crypto.createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex");
    const fresh = Math.abs(Date.now() / 1000 - Number(parts.t)) < 1800;
    if (!fresh || parts.v0 !== expected) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 403 });
    }

    const payload = JSON.parse(rawBody) as {
      data?: {
        conversation_id?: string;
        call_sid?: string;
        transcript?: Array<{ role: string; message: string }>;
        analysis?: {
          transcript_summary?: string;
          evaluation_criteria_results?: Record<string, unknown>;
          data_collection_results?: Record<string, { value?: unknown }>;
        };
        metadata?: { call_duration_secs?: number; phone_call?: { call_sid?: string } };
      };
    };

    const data = payload.data;
    const sid = data?.metadata?.phone_call?.call_sid || data?.call_sid || data?.conversation_id;
    if (!sid) {
      return NextResponse.json({ error: "Missing conversation_id / call_sid" }, { status: 400 });
    }

    const transcriptText = (data?.transcript ?? [])
      .map((t) => `${t.role}: ${t.message}`)
      .join("\n");
    const summary = data?.analysis?.transcript_summary ?? "";
    const collected = data?.analysis?.data_collection_results ?? {};
    const optOut = Boolean(collected.opt_out?.value) || /\b(stop calling|do not call|opt out)\b/i.test(transcriptText);
    const humanCallback = Boolean(collected.human_callback?.value);
    const interest = String(collected.interest_status?.value ?? "").toLowerCase();

    let outcome: CallOutcome = "Answered";
    if (optOut) outcome = "Opted Out";
    else if (humanCallback) outcome = "Callback Requested";
    else if (interest.includes("not")) outcome = "Not Interested";
    else if (interest.includes("interest") || interest === "yes") outcome = "Interested";

    const updated = await db.upsertCallStatusBySid(sid, {
      outcome,
      durationSec: data?.metadata?.call_duration_secs ?? 0,
      transcript: transcriptText,
      summary,
      optOutFlag: optOut,
      humanCallbackFlag: humanCallback,
      nextAction: optOut
        ? "Do not contact — opted out"
        : outcome === "Interested"
          ? "Schedule interview (Task 5)"
          : humanCallback
            ? "Human recruiter callback required"
            : "Review transcript summary",
    });

    return NextResponse.json({ ok: true, updated: Boolean(updated), outcome });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "ElevenLabs webhook failed" },
      { status: 500 }
    );
  }
}
