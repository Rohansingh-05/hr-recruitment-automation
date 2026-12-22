import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  mapTwilioStatusToOutcome,
  verifyTwilioSignature,
} from "@/lib/providers/twilio";

/**
 * Twilio StatusCallback & DTMF Gather webhook (idempotent via provider_call_sid).
 * Verifies X-Twilio-Signature when TWILIO_AUTH_TOKEN is configured.
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const params: Record<string, string> = {};
    for (const [key, val] of formData.entries()) {
      params[key] = String(val);
    }

    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!authToken) {
      return NextResponse.json({ error: "Twilio webhook not configured" }, { status: 503 });
    }
    {
      const signature = req.headers.get("x-twilio-signature") ?? "";
      const fullUrl =
        (process.env.TWILIO_WEBHOOK_BASE_URL?.replace(/\/$/, "") ?? "") +
        req.nextUrl.pathname;
      if (
        !verifyTwilioSignature({
          authToken,
          signatureHeader: signature,
          fullUrl: fullUrl || req.url,
          formParams: params,
        })
      ) {
        return NextResponse.json({ error: "Invalid Twilio signature" }, { status: 403 });
      }
    }

    const callSid = params.CallSid;
    if (!callSid) {
      return NextResponse.json({ error: "Missing CallSid" }, { status: 400 });
    }

    const digits = params.Digits;
    const outcome = mapTwilioStatusToOutcome(params.CallStatus || "", digits);
    const durationSec = Number(params.CallDuration ?? 0) || 0;

    const updated = await db.upsertCallStatusBySid(callSid, {
      outcome,
      durationSec,
      optOutFlag: digits === "9",
      humanCallbackFlag: digits === "0",
      recordingUrl: params.RecordingUrl || null,
      nextAction:
        digits === "9"
          ? "Stop all future contact (DTMF opt-out)"
          : digits === "0"
            ? "Assign human recruiter callback"
            : "",
    });

    // If DTMF Gather webhook, return polite TwiML response
    if (digits) {
      const msg =
        digits === "9"
          ? "You have been opted out from automated calls. Thank you and goodbye."
          : digits === "0"
            ? "A human recruiter will call you back during business hours. Thank you."
            : "Thank you for confirming. Our team will proceed with your screening.";
      return new NextResponse(
        `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="alice" language="en-IN">${msg}</Say></Response>`,
        { status: 200, headers: { "Content-Type": "text/xml" } }
      );
    }

    return NextResponse.json({ ok: true, updated: Boolean(updated) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Twilio webhook failed" },
      { status: 500 }
    );
  }
}
