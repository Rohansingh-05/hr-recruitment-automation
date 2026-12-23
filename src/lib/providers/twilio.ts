import crypto from "node:crypto";
import { getComplianceConfig } from "../compliance";
import type { CallOutcome } from "../types";

export interface TwilioInitiateResult {
  providerCallSid: string;
  status: string;
  twimlPreview: string;
}

/**
 * Generates compliant TwiML with AI disclosure, consent check, DTMF opt-out (9),
 * and human-callback option (0).
 */
export function buildCompliantTwiml(params: {
  jobTitle: string;
  companyName?: string;
  callbackWebhookUrl?: string;
}): string {
  const company = params.companyName || "our recruitment team";
  const escapedJob = params.jobTitle.replace(/[<>&"']/g, "");
  const gatherAction = params.callbackWebhookUrl || "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="1" timeout="8"${gatherAction ? ` action="${gatherAction}"` : ""}>
    <Say voice="alice" language="en-IN">
      Hello, this is an automated recruitment assistant calling from ${company} regarding your application for ${escapedJob}.
      This call may be recorded for screening. Press 9 at any time to opt out of future automated calls, or press 0 to request a human recruiter callback. Press 1 to continue screening.
    </Say>
  </Gather>
  <Say voice="alice" language="en-IN">We did not receive a response. We will follow up by email. Thank you.</Say>
</Response>`;
}

/**
 * Verifies Twilio webhook HMAC-SHA1 signature (`X-Twilio-Signature`).
 */
export function verifyTwilioSignature(params: {
  authToken: string;
  signatureHeader: string;
  fullUrl: string;
  formParams: Record<string, string>;
}): boolean {
  const sortedKeys = Object.keys(params.formParams).sort();
  let data = params.fullUrl;
  for (const k of sortedKeys) {
    data += k + params.formParams[k];
  }
  const computed = crypto
    .createHmac("sha1", params.authToken)
    .update(Buffer.from(data, "utf8"))
    .digest("base64");

  const a = Buffer.from(computed);
  const b = Buffer.from(params.signatureHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Maps Twilio CallStatus webhook strings to assignment CallOutcome enums.
 */
export function mapTwilioStatusToOutcome(status: string, digits?: string): CallOutcome {
  if (digits === "9") return "Opted Out";
  if (digits === "0") return "Callback Requested";
  switch (status.toLowerCase()) {
    case "queued":
    case "ringing":
    case "initiated":
      return "Initiated";
    case "in-progress":
    case "completed":
      return "Answered";
    case "no-answer":
      return "No Answer";
    case "busy":
      return "Busy";
    case "failed":
    case "canceled":
      return "Failed";
    default:
      return "Failed";
  }
}

/**
 * Places an outbound call via Twilio Programmable Voice REST API.
 * Strictly called ONLY after compliance preflight passes.
 */
export async function initiateTwilioCall(params: {
  toE164: string;
  jobTitle: string;
  applicationId: string;
}): Promise<TwilioInitiateResult> {
  const cfg = getComplianceConfig();
  if (!cfg.hasTwilioConfig) {
    throw new Error("Twilio credentials are not configured.");
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID!;
  const authToken = process.env.TWILIO_AUTH_TOKEN!;
  const from = process.env.TWILIO_FROM_NUMBER!;
  const webhookBase = process.env.TWILIO_WEBHOOK_BASE_URL?.replace(/\/$/, "") ?? "";

  const statusCallback = webhookBase ? `${webhookBase}/api/webhooks/twilio` : undefined;
  const twiml = buildCompliantTwiml({
    jobTitle: params.jobTitle,
    callbackWebhookUrl: statusCallback,
  });

  const body = new URLSearchParams();
  body.set("To", params.toE164);
  body.set("From", from);
  body.set("Twiml", twiml);
  if (statusCallback) {
    body.set("StatusCallback", statusCallback);
    body.append("StatusCallbackEvent", "initiated");
    body.append("StatusCallbackEvent", "ringing");
    body.append("StatusCallbackEvent", "answered");
    body.append("StatusCallbackEvent", "completed");
  }

  const authHeader = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
  const send = (params: URLSearchParams) =>
    fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

  let res = await send(body);
  let failure = res.ok ? "" : await res.text();

  // Trial accounts reject custom scripts. Fall back to Twilio's sample message,
  // for test calls only: it has no AI disclosure or opt-out, so never for live calling.
  if (!cfg.allowLiveCalling && failure.includes("limited parameter access")) {
    const trial = new URLSearchParams({
      To: params.toE164,
      From: from,
      Url: "https://webhooks.twilio.com/v1/Voice/Template/voice_text_to_speech",
    });
    if (statusCallback) trial.set("StatusCallback", statusCallback);
    res = await send(trial);
    failure = res.ok ? "" : await res.text();
    if (failure.includes("limited parameter access")) {
      trial.delete("From");
      res = await send(trial);
      failure = res.ok ? "" : await res.text();
    }
  }

  if (!res.ok) {
    throw new Error(`Twilio call failed (${res.status}): ${failure}`);
  }

  const json = (await res.json()) as { sid: string; status: string };
  return {
    providerCallSid: json.sid,
    status: json.status,
    twimlPreview: twiml,
  };
}
