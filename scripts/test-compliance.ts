import assert from "node:assert/strict";
import { normalizeIndianPhone, normalizeEmail, maskPhone } from "../src/lib/validation";
import { evaluateCallingPreflight, redactPiiForAi } from "../src/lib/compliance";
import { buildCsv, parseCsv } from "../src/lib/csv";
import { parseResumeText } from "../src/lib/resume-parser";
import type { CallLogRecord, CandidateRecord } from "../src/lib/types";

// 1. Indian mobile number normalization & validation
assert.equal(normalizeIndianPhone("9876543210").e164, "+919876543210");
assert.equal(normalizeIndianPhone("098765 43210").e164, "+919876543210");
assert.equal(normalizeIndianPhone("+91-98765-43210").e164, "+919876543210");
assert.equal(normalizeIndianPhone("5123456789").isValid, false); // invalid starting digit
assert.equal(normalizeIndianPhone("12345").isValid, false);
assert.equal(normalizeEmail("  Test.User@Example.COM "), "test.user@example.com");
assert.equal(maskPhone("+919876543210"), "+9198****10");

// 2. 5-point calling compliance gate
const baseCandidate: CandidateRecord = {
  id: "cand-1",
  fullName: "Test Internal User",
  email: "internal@example.com",
  phoneRaw: "9876543210",
  phoneE164: "+919876543210",
  location: "Bengaluru",
  experienceYears: 3,
  skills: ["Node.js", "React"],
  education: "B.Tech",
  consentStatus: "Granted",
  consentNote: "Recorded",
  consentAt: "2026-01-01T06:00:00.000Z",
  doNotCall: false,
  optOutAt: null,
  createdAt: "2026-01-01T06:00:00.000Z",
  updatedAt: "2026-01-01T06:00:00.000Z",
};

// 12:00 PM IST (06:30 UTC) => inside 10-19 IST window
const middayIst = new Date("2026-05-01T06:30:00.000Z");
const passReport = evaluateCallingPreflight(baseCandidate, [], middayIst);
assert.equal(passReport.blockedReasons.length, 0, "Expected midday valid candidate to pass");
assert.equal(passReport.allowedToTestDryRun, true);

// 11:00 PM IST (17:30 UTC) => outside calling window
const lateNightIst = new Date("2026-05-01T17:30:00.000Z");
const windowFail = evaluateCallingPreflight(baseCandidate, [], lateNightIst);
assert.equal(windowFail.allowedToTestDryRun, false);
assert.ok(windowFail.blockedReasons.some((r) => r.includes("IST Calling Window")));

// Opted out => must block immediately
const optedOut = evaluateCallingPreflight(
  { ...baseCandidate, doNotCall: true, consentStatus: "Revoked" },
  [],
  middayIst
);
assert.equal(optedOut.allowedToTestDryRun, false);
assert.ok(optedOut.blockedReasons.some((r) => r.includes("Opt-Out")));

// Attempt cap reached => must block
const prevCalls: CallLogRecord[] = [1, 2].map((n) => ({
  id: `c-${n}`,
  applicationId: "a-1",
  candidateId: "cand-1",
  providerCallSid: `sid-${n}`,
  provider: "dry-run",
  isTest: true,
  phoneMasked: "+9198****10",
  attemptNo: n,
  consentVerified: true,
  outcome: "No Answer",
  blockedReason: null,
  optOutFlag: false,
  humanCallbackFlag: false,
  durationSec: 0,
  transcript: "",
  summary: "",
  recordingUrl: null,
  nextAction: "",
  startedAt: new Date("2026-04-30T06:30:00.000Z").toISOString(),
  endedAt: null,
}));
const capFail = evaluateCallingPreflight(baseCandidate, prevCalls, middayIst);
assert.ok(capFail.blockedReasons.some((r) => r.includes("Frequency")));

// 3. PII redaction before AI scoring
const redacted = redactPiiForAi(
  "Contact Priya Sharma at priya.sharma@example.com or +91 98765 43210. Skills: React, Node.js",
  { fullName: "Priya Sharma", email: "priya.sharma@example.com", phoneE164: "+919876543210" }
);
assert.ok(!redacted.includes("priya.sharma@example.com"));
assert.ok(!redacted.includes("98765 43210"));
assert.ok(!redacted.includes("Priya Sharma"));
assert.ok(redacted.includes("React"));

// 4. Resume parser heuristic
const parsed = parseResumeText(
  "Aarav Mehta\naarav@example.com\n+91 9876543210\nB.Tech Computer Science\n3 years of experience with React, Node.js, PostgreSQL"
);
assert.equal(parsed.extractedEmail, "aarav@example.com");
assert.ok(parsed.extractedSkills.includes("React"));
assert.ok(parsed.extractedSkills.includes("PostgreSQL"));
assert.equal(parsed.extractedExperienceYears, 3);

// 5. CSV roundtrip & formula injection safety
const csv = buildCsv(["Name", "Formula", "Phone"], [["Alice", "=SUM(A1)", "+919876543210"]]);
assert.ok(csv.includes("'=SUM(A1)"));
assert.ok(csv.includes("+919876543210"));
const parsedCsv = parseCsv(csv);
assert.equal(parsedCsv.rows.length, 1);
assert.equal(parsedCsv.rows[0].Phone, "+919876543210");

console.log("ALL_COMPLIANCE_CHECKS_PASSED");
