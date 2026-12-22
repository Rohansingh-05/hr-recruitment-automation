"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import type { AuditLogRecord, DashboardMetrics } from "@/lib/types";

const EXPORTS = [
  {
    type: "jobs",
    title: "1. Indeed Posting Tracker",
    desc: "Task 1 output — job codes, titles, salaries, links/refs, and posting statuses.",
  },
  {
    type: "summary",
    title: "2. Applicant Category Summary",
    desc: "Task 2 output — category-wise counts and share percentages.",
  },
  {
    type: "candidates",
    title: "3. Filtered Candidate Database",
    desc: "Task 3 output — deduplicated records, AI/rubric scores, shortlist status, priority, consent & DNC.",
  },
  {
    type: "calls",
    title: "4. Automated Calling Log",
    desc: "Task 4 output — masked numbers, test/live tags, outcomes, blocked reasons, opt-out & callback flags.",
  },
  {
    type: "interviews",
    title: "5. Interview Schedule",
    desc: "Task 5 output — candidate details, IST date/time, mode, venue/link, interviewer & confirmation status.",
  },
];

export default function ReportsPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/dashboard", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/audit?limit=100", { cache: "no-store" }).then((r) => r.json()),
    ]).then(([m, a]) => {
      setMetrics(m);
      setLogs(a.logs ?? []);
    });
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Reports, Deliverables & Audit Trail
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Download all 5 CSV trackers directly from the database or print the live Final Report.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Printer className="h-4 w-4" />
          Print / Save Final Report PDF
        </button>
      </div>

      {/* Deliverable Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 no-print">
        {EXPORTS.map((exp) => (
          <div
            key={exp.type}
            className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <h2 className="text-sm font-semibold text-slate-900">{exp.title}</h2>
              <p className="text-xs text-slate-500 mt-1">{exp.desc}</p>
            </div>
            <a
              href={`/api/export/${exp.type}`}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Download CSV
            </a>
          </div>
        ))}
      </div>

      {/* Printable Live Final Report */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-lg font-bold text-slate-900">
            Recruitment Workflow Execution — Live Final Report Snapshot
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generated directly from database ({metrics?.databaseEngine?.toUpperCase() ?? "DB"}) on{" "}
            {new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            ["Live Indeed Postings", `${metrics?.liveIndeedJobs ?? 0} / 3 min`],
            ["Total Applications", metrics?.totalApplications ?? 0],
            ["Unique Candidates", metrics?.totalCandidates ?? 0],
            ["Shortlisted", metrics?.shortlistedCandidates ?? 0],
            ["AI / Rubric Scored", metrics?.aiScoredCandidates ?? 0],
            ["Calls Completed", metrics?.callsCompleted ?? 0],
            ["Gate-Blocked / Opt-Out", `${metrics?.callsBlocked ?? 0} / ${metrics?.optOutCount ?? 0}`],
            ["Interviews Scheduled", `${metrics?.interviewsScheduled ?? 0} (${metrics?.interviewsConfirmed ?? 0} confirmed)`],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">{label}</div>
              <div className="text-lg font-bold text-slate-900 mt-0.5">{val}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-lg border border-slate-100 p-4 space-y-1.5">
            <div className="font-semibold text-slate-800">Category-Wise Breakdown</div>
            {metrics && Object.keys(metrics.categoryCounts).length > 0 ? (
              Object.entries(metrics.categoryCounts).map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span className="text-slate-600">{k}</span>
                  <span className="font-semibold text-slate-900">{v}</span>
                </div>
              ))
            ) : (
              <p className="text-slate-400">No applications recorded yet.</p>
            )}
          </div>
          <div className="rounded-lg border border-slate-100 p-4 space-y-1.5">
            <div className="font-semibold text-slate-800">Call Outcome Summary</div>
            {metrics && Object.keys(metrics.callOutcomeCounts).length > 0 ? (
              Object.entries(metrics.callOutcomeCounts).map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span className="text-slate-600">{k}</span>
                  <span className="font-semibold text-slate-900">{v}</span>
                </div>
              ))
            ) : (
              <p className="text-slate-400">No call logs recorded yet.</p>
            )}
          </div>
        </div>

        <div className="text-xs text-slate-600 space-y-1 border-t border-slate-100 pt-4">
          <div className="font-semibold text-slate-800">Compliance Attestation</div>
          <p>
            • Zero dummy data used in production dashboards or reports. All counts read directly from the database.
          </p>
          <p>
            • Only permitted Indeed features / CSV exports supported (no scraping or unauthorized bots).
          </p>
          <p>
            • Direct PII redaction, third-party AI approval gate, and 5-point Indian calling compliance gate enforced server-side.
          </p>
        </div>
      </div>

      {/* Full Audit Log */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden no-print">
        <div className="px-5 py-3.5 border-b border-slate-100 text-sm font-semibold text-slate-900">
          Complete Activity & Audit History ({logs.length})
        </div>
        {logs.length === 0 ? (
          <p className="text-xs text-slate-400 p-6 text-center">No audit entries yet.</p>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
                <tr>
                  <th className="px-4 py-2 font-semibold">Timestamp (IST)</th>
                  <th className="px-4 py-2 font-semibold">Actor</th>
                  <th className="px-4 py-2 font-semibold">Action</th>
                  <th className="px-4 py-2 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2 whitespace-nowrap text-slate-500">
                      {new Date(l.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
                    </td>
                    <td className="px-4 py-2 font-mono text-[11px] text-slate-600">{l.actor}</td>
                    <td className="px-4 py-2 font-mono text-[11px] text-blue-700">{l.action}</td>
                    <td className="px-4 py-2 text-slate-700">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
