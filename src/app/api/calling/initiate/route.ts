import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { evaluateCallingPreflight, getComplianceConfig } from "@/lib/compliance";
import { initiateCallSchema, maskPhone } from "@/lib/validation";
import { initiateTwilioCall } from "@/lib/providers/twilio";
import { initiateElevenLabsOutboundCall } from "@/lib/providers/elevenlabs";

/**
 * Initiates an automated call OR a compliant dry-run test log.
 * Always runs the 5-point Indian telecom/DPDP compliance gate first.
 * Live outbound dialing is BLOCKED unless ALLOW_LIVE_CALLING=true (or approved test number).
 */
export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = initiateCallSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { applicationId, mode, simulatedOutcome, simulatedTranscript, simulatedSummary } =
      parsed.data;
    const app = await db.getApplication(applicationId);
    if (!app || !app.candidate) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }

    const candidate = app.candidate;
    const previousCalls = await db.listCallLogs(candidate.id);
    // Dry runs never use up a candidate's real call attempts
    const preflight = evaluateCallingPreflight(
      candidate,
      mode === "live" ? previousCalls.filter((c) => c.provider !== "dry-run") : previousCalls
    );
    const cfg = getComplianceConfig();
    const phoneMasked = maskPhone(candidate.phoneE164 || candidate.phoneRaw);

    // Log blocked attempt immediately if compliance fails
    if (preflight.blockedReasons.length > 0) {
      const blockedOutcome = !preflight.phoneE164
        ? "Invalid Number"
        : candidate.doNotCall || candidate.consentStatus === "Revoked"
          ? "Blocked"
          : "Blocked";

      const log = await db.recordCallLog({
        applicationId: app.id,
        candidateId: candidate.id,
        providerCallSid: `blocked-${crypto.randomUUID()}`,
        provider: "compliance-gate",
        isTest: mode === "dry-run" || preflight.isApprovedTestNumber,
        phoneMasked,
        attemptNo: preflight.attemptCount + 1,
        consentVerified: candidate.consentStatus === "Granted",
        outcome: blockedOutcome,
        blockedReason: preflight.blockedReasons.join(" | "),
        optOutFlag: candidate.doNotCall,
        humanCallbackFlag: false,
        durationSec: 0,
        transcript: "",
        summary: "Call blocked automatically by 5-point compliance gate before dialing.",
        recordingUrl: null,
        nextAction: candidate.doNotCall
          ? "Do not contact — opted out"
          : "Resolve compliance gate before retrying",
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
      });

      return NextResponse.json(
        {
          blocked: true,
          log,
          preflight,
          error: "Blocked by compliance gate. See logged safeguard reason.",
        },
        { status: 409 }
      );
    }

    // Dry-run test mode (safe prototype demo for Task 4)
    if (mode === "dry-run") {
      const outcome = simulatedOutcome ?? "Interested";
      const optOut = outcome === "Opted Out";
      const humanCallback = outcome === "Callback Requested";
      const nextAction = optOut
        ? "Stop all automated calls immediately"
        : outcome === "Interested"
          ? "Schedule interview (Task 5)"
          : humanCallback
            ? "Assign human recruiter callback"
            : outcome === "No Answer" || outcome === "Busy"
              ? "Schedule max 1 retry after cooldown inside IST window"
              : "Close calling loop / update status";

      const log = await db.recordCallLog({
        applicationId: app.id,
        candidateId: candidate.id,
        providerCallSid: `dryrun-${crypto.randomUUID()}`,
        provider: "dry-run",
        isTest: true,
        phoneMasked,
        attemptNo: preflight.attemptCount + 1,
        consentVerified: true,
        outcome,
        blockedReason: null,
        optOutFlag: optOut,
        humanCallbackFlag: humanCallback,
        durationSec: outcome === "No Answer" || outcome === "Busy" ? 0 : 75,
        transcript:
          simulatedTranscript ||
          `[DRY-RUN TEST LOG] AI disclosed identity & opt-out (Press 9 / say STOP) + human callback (Press 0). Simulated outcome: ${outcome}.`,
        summary:
          simulatedSummary ||
          `Dry-run compliance test completed with outcome "${outcome}". No external PSTN call was placed.`,
        recordingUrl: null,
        nextAction,
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
      });

      return NextResponse.json({ blocked: false, log, preflight }, { status: 201 });
    }

    // Live outbound mode — strictly gated by ALLOW_LIVE_CALLING or APPROVED_TEST_NUMBERS
    if (!cfg.allowLiveCalling && !preflight.isApprovedTestNumber) {
      return NextResponse.json(
        {
          error:
            "Live calling is locked (ALLOW_LIVE_CALLING=false). Add an internal test number to APPROVED_TEST_NUMBERS or obtain written approval before launching live calls.",
        },
        { status: 403 }
      );
    }

    // Prefer ElevenLabs Conversational AI outbound if configured; fallback to Twilio TwiML
    let providerCallSid: string;
    if (cfg.hasElevenLabsConfig && process.env.ELEVENLABS_PHONE_NUMBER_ID) {
      const res = await initiateElevenLabsOutboundCall({
        toNumber: preflight.phoneE164!,
        candidateFirstName: candidate.fullName.split(" ")[0] || "Candidate",
        jobTitle: app.jobTitle || "Open Position",
        applicationId: app.id,
      });
      providerCallSid = res.callSid || res.conversationId;
    } else if (cfg.hasTwilioConfig) {
      const res = await initiateTwilioCall({
        toE164: preflight.phoneE164!,
        jobTitle: app.jobTitle || "Open Position",
        applicationId: app.id,
      });
      providerCallSid = res.providerCallSid;
    } else {
      return NextResponse.json(
        { error: "Neither Twilio nor ElevenLabs credentials are configured in .env.local." },
        { status: 503 }
      );
    }

    const log = await db.recordCallLog({
      applicationId: app.id,
      candidateId: candidate.id,
      providerCallSid,
      provider: "twilio-elevenlabs",
      isTest: preflight.isApprovedTestNumber && !cfg.allowLiveCalling,
      phoneMasked,
      attemptNo: preflight.attemptCount + 1,
      consentVerified: true,
      outcome: "Initiated",
      blockedReason: null,
      optOutFlag: false,
      humanCallbackFlag: false,
      durationSec: 0,
      transcript: "",
      summary: "Outbound call initiated after passing all 5 compliance gates.",
      recordingUrl: null,
      nextAction: "Await provider webhook callback",
      startedAt: new Date().toISOString(),
      endedAt: null,
    });

    return NextResponse.json({ blocked: false, log, preflight }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to initiate call" },
      { status: 500 }
    );
  }
}
