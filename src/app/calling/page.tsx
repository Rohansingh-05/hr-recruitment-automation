"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  PhoneCall,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  ApplicationRecord,
  CallLogRecord,
  PreflightReport,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";

const DRY_RUN_OUTCOMES = [
  "Interested",
  "Answered",
  "Callback Requested",
  "No Answer",
  "Busy",
  "Not Interested",
  "Opted Out",
] as const;

export default function CallingPage() {
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [calls, setCalls] = useState<CallLogRecord[]>([]);
  const [selectedAppId, setSelectedAppId] = useState("");
  const [preflight, setPreflight] = useState<PreflightReport | null>(null);
  const [simOutcome, setSimOutcome] = useState<(typeof DRY_RUN_OUTCOMES)[number]>("Interested");
  const [simSummary, setSimSummary] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function load() {
    const [aRes, cRes] = await Promise.all([
      fetch("/api/candidates", { cache: "no-store" }),
      fetch("/api/calling/log", { cache: "no-store" }),
    ]);
    if (aRes.ok) {
      const ad = await aRes.json();
      const list = (ad.applications ?? []) as ApplicationRecord[];
      setApps(list);
      if (!selectedAppId && list[0]?.id) setSelectedAppId(list[0].id);
    }
    if (cRes.ok) {
      const cd = await cRes.json();
      setCalls(cd.calls ?? []);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedAppId) {
      setPreflight(null);
      return;
    }
    fetch(`/api/calling/preflight?applicationId=${encodeURIComponent(selectedAppId)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPreflight(d?.report ?? null))
      .catch(() => setPreflight(null));
  }, [selectedAppId, calls.length]);

  async function trigger(mode: "dry-run" | "live") {
    if (!selectedAppId) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/calling/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicationId: selectedAppId,
          mode,
          simulatedOutcome: simOutcome,
          simulatedSummary: simSummary || undefined,
        }),
      });
      const data = await res.json();
      if (data.blocked) {
        setBanner({
          type: "err",
          text: `Blocked by compliance gate & logged: ${data.preflight?.blockedReasons?.join(" | ")}`,
        });
      } else if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Call action failed" });
      } else {
        setBanner({
          type: "ok",
          text: `Recorded ${mode === "dry-run" ? "dry-run test log" : "live outbound call"} with outcome "${data.log.outcome}".`,
        });
        setSimSummary("");
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Automated Calling & Compliance Gate (India)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Task 4 — 5-point TRAI/DPDP safeguard check, dry-run testing, Twilio + ElevenLabs ready.
          </p>
        </div>
        <a
          href="/api/export/calls"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          Export Call Log CSV
        </a>
      </div>

      {/* Visual End-to-End Calling Architecture Diagram */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">
          Proposed Calling Workflow Architecture
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            "Shortlisted + HR Approved",
            "5-Point Compliance Gate (+91 / DNC / Consent / IST / Cap)",
            "n8n Trigger",
            "Twilio Voice (+91)",
            "ElevenLabs AI Agent (Opt-Out 9 / Human 0)",
            "Grok Summary + Webhook DB Log",
          ].map((step, i, arr) => (
            <div key={step} className="flex items-center gap-2">
              <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 font-medium text-blue-900">
                {step}
              </div>
              {i < arr.length - 1 && <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />}
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500 mt-3">
          Bulk automated calling stays disabled until written compliance approval, telecom registration, and test-number sign-off are complete.
        </p>
      </div>

      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs ${
            banner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Preflight Checker + Test Runner */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            5-Point Preflight Safeguard Check
          </h2>
          {apps.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 rounded-lg">
              Add a real candidate (or approved internal test record) on the Candidates page to test compliance gates.
            </p>
          ) : (
            <>
              <div className="text-xs">
                <label className="block font-medium text-slate-700 mb-1">
                  Select Candidate / Application
                </label>
                <select
                  value={selectedAppId}
                  onChange={(e) => setSelectedAppId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.candidate?.fullName} — {a.jobTitle} ({a.candidate?.phoneE164 || a.candidate?.phoneRaw || "No phone"}) • {a.shortlistStatus}
                    </option>
                  ))}
                </select>
              </div>

              {preflight && (
                <div className="space-y-2 text-xs">
                  {preflight.checks.map((chk) => (
                    <div
                      key={chk.name}
                      className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 ${
                        chk.passed
                          ? "border-emerald-200 bg-emerald-50/50 text-emerald-900"
                          : "border-rose-200 bg-rose-50/60 text-rose-900"
                      }`}
                    >
                      {chk.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold">{chk.name}</div>
                        <div className="text-[11px] opacity-85">{chk.reason}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Test Call Runner & Live Gate
          </h2>
          <p className="text-xs text-slate-500">
            Use <strong>Dry-Run Test</strong> to verify every outcome and safeguard log without dialing any PSTN number. Failed compliance checks are automatically logged as <code>Blocked</code> / <code>Invalid Number</code>.
          </p>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Simulated Outcome (Dry-Run Only)
              </label>
              <select
                value={simOutcome}
                onChange={(e) => setSimOutcome(e.target.value as (typeof DRY_RUN_OUTCOMES)[number])}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                {DRY_RUN_OUTCOMES.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Test Notes / Summary (Optional)
              </label>
              <textarea
                rows={2}
                value={simSummary}
                onChange={(e) => setSimSummary(e.target.value)}
                placeholder="e.g., Tested opt-out propagation on internal test record"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy || !selectedAppId}
                onClick={() => trigger("dry-run")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <PhoneCall className="h-3.5 w-3.5" />
                Run Dry-Run Compliance Test
              </button>
              <button
                type="button"
                disabled={busy || !selectedAppId}
                onClick={() => trigger("live")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50"
              >
                Initiate Live Call (Gated)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Call Log Table */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Call Log & Safeguard Audit Trail
        </h2>
        {calls.length === 0 ? (
          <EmptyState
            icon={PhoneCall}
            title="No call logs recorded yet"
            description="Every dry-run test, gate-blocked attempt, opt-out event, and approved live call will appear here automatically."
          />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Candidate / Role</th>
                    <th className="px-4 py-3 font-semibold">Phone (Masked)</th>
                    <th className="px-4 py-3 font-semibold">Mode / Att.</th>
                    <th className="px-4 py-3 font-semibold">Outcome</th>
                    <th className="px-4 py-3 font-semibold">Flags</th>
                    <th className="px-4 py-3 font-semibold">Summary / Reason</th>
                    <th className="px-4 py-3 font-semibold">Next Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {calls.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{c.candidateName}</div>
                        <div className="text-[11px] text-slate-500">{c.jobTitle}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {c.phoneMasked}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {c.isTest ? "TEST" : "LIVE"} • #{c.attemptNo}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={c.outcome} />
                      </td>
                      <td className="px-4 py-3 text-[10px] space-x-1">
                        {c.consentVerified && (
                          <span className="text-emerald-700 font-medium">Consent</span>
                        )}
                        {c.optOutFlag && (
                          <span className="text-rose-700 font-bold">OPT-OUT</span>
                        )}
                        {c.humanCallbackFlag && (
                          <span className="text-indigo-700 font-medium">Human CB</span>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-[260px] text-slate-600">
                        {c.blockedReason || c.summary}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{c.nextAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
