import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluateCallingPreflight, getComplianceConfig } from "@/lib/compliance";
import { maskPhone } from "@/lib/validation";
import { POST as initiate } from "../initiate/route";

let running = false;
const RETRYABLE = ["No Answer", "Busy", "Failed"];

/**
 * Places at most ONE call per request to the next eligible shortlisted candidate.
 * Trigger on a schedule. Off unless AUTO_CALLING_ENABLED=true.
 */
export async function GET(req: NextRequest) {
  const cfg = getComplianceConfig();
  if (process.env.AUTO_CALLING_ENABLED !== "true") {
    return NextResponse.json({ called: 0, reason: "AUTO_CALLING_ENABLED is not true" });
  }
  if (!cfg.hasTwilioConfig && !cfg.hasElevenLabsConfig) {
    return NextResponse.json({ called: 0, reason: "No calling provider configured" });
  }
  if (running) return NextResponse.json({ called: 0, reason: "Already running" });
  running = true;
  try {
    for (const app of await db.listApplications()) {
      const c = app.candidate;
      if (!c || app.shortlistStatus !== "Shortlisted") continue;
      const calls = (await db.listCallLogs(c.id)).filter(
        (x) => x.provider !== "dry-run" && x.outcome !== "Blocked"
      );
      if (calls.length && !RETRYABLE.includes(calls[0].outcome)) continue;
      const pre = evaluateCallingPreflight(c, calls);
      if (pre.blockedReasons.length) continue;
      if (!cfg.allowLiveCalling && !pre.isApprovedTestNumber) continue;

      const res = await initiate(
        new NextRequest(new URL("/api/calling/initiate", req.url), {
          method: "POST",
          body: JSON.stringify({ applicationId: app.id, mode: "live" }),
        })
      );
      if (!res.ok) {
        const { error } = await res.json();
        // Log the failure so attempt cap and cooldown apply to it
        await db.recordCallLog({
          applicationId: app.id,
          candidateId: c.id,
          providerCallSid: `error-${crypto.randomUUID()}`,
          provider: "twilio-elevenlabs",
          isTest: !cfg.allowLiveCalling,
          phoneMasked: maskPhone(pre.phoneE164),
          attemptNo: calls.length + 1,
          consentVerified: true,
          outcome: "Failed",
          blockedReason: null,
          optOutFlag: false,
          humanCallbackFlag: false,
          durationSec: 0,
          transcript: "",
          summary: String(error).slice(0, 500),
          recordingUrl: null,
          nextAction: "Check calling provider settings",
          startedAt: new Date().toISOString(),
          endedAt: new Date().toISOString(),
        });
      }
      return NextResponse.json({ called: res.ok ? 1 : 0 });
    }
    return NextResponse.json({ called: 0, reason: "No eligible candidate" });
  } finally {
    running = false;
  }
}
