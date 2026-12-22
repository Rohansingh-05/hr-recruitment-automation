import type {
  CallLogRecord,
  CandidateRecord,
  ComplianceCheckResult,
  PreflightReport,
} from "./types";
import { INDIAN_MOBILE_E164_REGEX } from "./validation";

export interface RuntimeComplianceConfig {
  allowThirdPartyAi: boolean;
  allowLiveCalling: boolean;
  approvedTestNumbers: string[];
  callWindowStartHourIst: number;
  callWindowEndHourIst: number;
  maxCallAttempts: number;
  callCooldownHours: number;
  hasGrokKey: boolean;
  hasTwilioConfig: boolean;
  hasElevenLabsConfig: boolean;
  hasN8nWebhook: boolean;
}

export function getComplianceConfig(): RuntimeComplianceConfig {
  const startRaw = Number(process.env.CALL_WINDOW_START_HOUR_IST ?? "10");
  const endRaw = Number(process.env.CALL_WINDOW_END_HOUR_IST ?? "19");
  const maxRaw = Number(process.env.MAX_CALL_ATTEMPTS ?? "2");
  const cooldownRaw = Number(process.env.CALL_COOLDOWN_HOURS ?? "4");

  const approvedTestNumbers = (process.env.APPROVED_TEST_NUMBERS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => INDIAN_MOBILE_E164_REGEX.test(s));

  return {
    allowThirdPartyAi: process.env.ALLOW_THIRD_PARTY_AI === "true",
    allowLiveCalling: process.env.ALLOW_LIVE_CALLING === "true",
    approvedTestNumbers,
    callWindowStartHourIst: Number.isFinite(startRaw) ? startRaw : 10,
    callWindowEndHourIst: Number.isFinite(endRaw) ? endRaw : 19,
    maxCallAttempts: Number.isFinite(maxRaw) && maxRaw > 0 ? maxRaw : 2,
    callCooldownHours: Number.isFinite(cooldownRaw) && cooldownRaw >= 0 ? cooldownRaw : 4,
    hasGrokKey: Boolean(process.env.GROK_API_KEY?.trim()),
    hasTwilioConfig: Boolean(
      process.env.TWILIO_ACCOUNT_SID?.trim() &&
        process.env.TWILIO_AUTH_TOKEN?.trim() &&
        process.env.TWILIO_FROM_NUMBER?.trim()
    ),
    hasElevenLabsConfig: Boolean(
      process.env.ELEVENLABS_API_KEY?.trim() && process.env.ELEVENLABS_AGENT_ID?.trim()
    ),
    hasN8nWebhook: Boolean(process.env.N8N_WEBHOOK_URL?.trim()),
  };
}

export function getCurrentIstTime(now: Date = new Date()): {
  hour: number;
  minute: number;
  formatted: string;
} {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const formatted = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(now);

  return { hour: hour === 24 ? 0 : hour, minute, formatted };
}

/**
 * 5-Point Automated Calling Compliance Gate (India / ITECHSERV Task 4)
 * Enforced server-side BEFORE any outbound call or automated retry.
 */
export function evaluateCallingPreflight(
  candidate: CandidateRecord,
  previousCalls: CallLogRecord[],
  now: Date = new Date()
): PreflightReport {
  const cfg = getComplianceConfig();
  const ist = getCurrentIstTime(now);
  const phoneE164 = candidate.phoneE164;

  // Count non-blocked real attempts (dry-run excluded from blocking live test loops? count both non-blocked)
  const effectiveAttempts = previousCalls.filter((c) => c.outcome !== "Blocked");
  const attemptCount = effectiveAttempts.length;
  const lastCall = effectiveAttempts[0]; // sorted DESC by startedAt

  const isApprovedTestNumber = Boolean(
    phoneE164 && cfg.approvedTestNumbers.includes(phoneE164)
  );

  // Check 1: Valid Indian mobile E.164 format
  const validPhone = Boolean(phoneE164 && INDIAN_MOBILE_E164_REGEX.test(phoneE164));

  // Check 2: Opt-out / DNC
  const notOptedOut = !candidate.doNotCall && candidate.consentStatus !== "Revoked";

  // Check 3: Explicit consent recorded
  const consentGranted = candidate.consentStatus === "Granted";

  // Check 4: Allowed IST calling window
  const inCallingWindow =
    ist.hour >= cfg.callWindowStartHourIst && ist.hour < cfg.callWindowEndHourIst;

  // Check 5: Attempt cap & cooldown
  let cooldownOk = true;
  let cooldownMsg = "";
  if (lastCall && cfg.callCooldownHours > 0) {
    const hoursSince =
      (now.getTime() - new Date(lastCall.startedAt).getTime()) / (1000 * 60 * 60);
    if (hoursSince < cfg.callCooldownHours) {
      cooldownOk = false;
      const waitMin = Math.ceil((cfg.callCooldownHours - hoursSince) * 60);
      cooldownMsg = `Cooldown active (${waitMin} min remaining)`;
    }
  }
  const withinAttemptCap = attemptCount < cfg.maxCallAttempts;

  const checks: ComplianceCheckResult[] = [
    {
      name: "Indian Mobile Format (+91)",
      passed: validPhone,
      reason: validPhone
        ? `Valid E.164 format (${phoneE164})`
        : "Missing or invalid Indian mobile number (must match ^\\+91[6-9]\\d{9}$)",
    },
    {
      name: "Opt-Out / Do-Not-Call",
      passed: notOptedOut,
      reason: notOptedOut
        ? "Candidate has not opted out"
        : "Candidate opted out / flagged Do Not Call — stop all contact immediately",
    },
    {
      name: "Consent Basis Recorded",
      passed: consentGranted,
      reason: consentGranted
        ? "Explicit recruitment call consent recorded"
        : `Consent status is "${candidate.consentStatus}" — record consent before automated calling`,
    },
    {
      name: "IST Calling Window",
      passed: inCallingWindow,
      reason: inCallingWindow
        ? `Current time ${ist.formatted} IST is within ${cfg.callWindowStartHourIst}:00–${cfg.callWindowEndHourIst}:00 IST`
        : `Outside permitted calling window (${cfg.callWindowStartHourIst}:00–${cfg.callWindowEndHourIst}:00 IST; now ${ist.formatted} IST)`,
    },
    {
      name: "Frequency & Cooldown Limit",
      passed: withinAttemptCap && cooldownOk,
      reason:
        !withinAttemptCap
          ? `Reached max attempts (${attemptCount}/${cfg.maxCallAttempts}) — switch to email/async follow-up`
          : !cooldownOk
            ? cooldownMsg
            : `Attempt ${attemptCount + 1} of ${cfg.maxCallAttempts} permitted`,
    },
  ];

  const blockedReasons = checks.filter((c) => !c.passed).map((c) => `${c.name}: ${c.reason}`);

  // Dry-run is allowed whenever the hard candidate safeguards pass (valid phone, not opted out, consent)
  // OR even to test blocking logic — the initiate route explicitly logs blocked calls if checks fail.
  const coreSafeguardsPass = validPhone && notOptedOut && consentGranted && withinAttemptCap;

  const liveGateOpen = cfg.allowLiveCalling || isApprovedTestNumber;
  const allowedToCallLive =
    checks.every((c) => c.passed) && liveGateOpen && cfg.hasTwilioConfig;

  return {
    allowedToCallLive,
    allowedToTestDryRun: coreSafeguardsPass && inCallingWindow && cooldownOk,
    isApprovedTestNumber,
    phoneE164,
    attemptCount,
    maxAttempts: cfg.maxCallAttempts,
    istHour: ist.hour,
    istFormatted: ist.formatted,
    checks,
    blockedReasons,
  };
}

/**
 * Redacts direct PII (emails, phone numbers, candidate name) before sending
 * resume or transcript text to an approved third-party AI API (DPDP Act minimization).
 */
export function redactPiiForAi(
  text: string,
  candidate?: { fullName?: string; email?: string | null; phoneRaw?: string | null; phoneE164?: string | null }
): string {
  let out = text;
  // Redact email addresses
  out = out.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[REDACTED_EMAIL]");
  // Redact Indian/international phone numbers
  out = out.replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, "[REDACTED_PHONE]");
  out = out.replace(/\+?\d[\d\s\-()]{8,}\d/g, "[REDACTED_PHONE]");

  if (candidate?.email) {
    out = out.split(candidate.email).join("[REDACTED_EMAIL]");
  }
  if (candidate?.phoneRaw && candidate.phoneRaw.length >= 6) {
    out = out.split(candidate.phoneRaw).join("[REDACTED_PHONE]");
  }
  if (candidate?.phoneE164) {
    out = out.split(candidate.phoneE164).join("[REDACTED_PHONE]");
  }
  if (candidate?.fullName && candidate.fullName.trim().length >= 3) {
    const escaped = candidate.fullName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(escaped, "gi"), "[CANDIDATE_NAME]");
  }
  return out;
}
