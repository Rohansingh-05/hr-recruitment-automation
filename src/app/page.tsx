"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import type { DashboardMetrics } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

interface SettingsPayload {
  databaseEngine: string;
  istNow: { formatted: string; hour: number };
  compliance: {
    allowThirdPartyAi: boolean;
    allowLiveCalling: boolean;
    approvedTestNumbersCount: number;
    callWindowStartHourIst: number;
    callWindowEndHourIst: number;
    maxCallAttempts: number;
  };
  providers: {
    grokConfigured: boolean;
    twilioConfigured: boolean;
    elevenlabsConfigured: boolean;
    n8nConfigured: boolean;
  };
}

export default function DashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [mRes, sRes] = await Promise.all([
        fetch("/api/dashboard", { cache: "no-store" }),
        fetch("/api/settings", { cache: "no-store" }),
      ]);
      if (mRes.ok) setMetrics(await mRes.json());
      if (sRes.ok) setSettings(await sRes.json());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const kpis = metrics
    ? [
        {
          label: "Active Job Openings",
          value: metrics.activeJobs,
          sub: `${metrics.liveIndeedJobs} live on Indeed • ${metrics.totalJobs} total`,
          icon: Briefcase,
          color: "text-blue-600 bg-blue-50",
          href: "/jobs",
        },
        {
          label: "Total Applications",
          value: metrics.totalApplications,
          sub: `${metrics.totalCandidates} unique candidates`,
          icon: Users,
          color: "text-indigo-600 bg-indigo-50",
          href: "/candidates",
        },
        {
          label: "Pending Screening",
          value: metrics.pendingScreening,
          sub: `${metrics.aiScoredCandidates} AI/rubric scored`,
          icon: Clock,
          color: "text-amber-600 bg-amber-50",
          href: "/candidates",
        },
        {
          label: "Shortlisted",
          value: metrics.shortlistedCandidates,
          sub: `${metrics.conversionRates.shortlistRate}% shortlist rate`,
          icon: Sparkles,
          color: "text-emerald-600 bg-emerald-50",
          href: "/candidates",
        },
        {
          label: "Calls Completed / Pending",
          value: `${metrics.callsCompleted} / ${metrics.callsPending}`,
          sub: `${metrics.callsBlocked} blocked • ${metrics.optOutCount} opted out`,
          icon: PhoneCall,
          color: "text-sky-600 bg-sky-50",
          href: "/calling",
        },
        {
          label: "Interviews Scheduled",
          value: metrics.interviewsScheduled,
          sub: `${metrics.interviewsConfirmed} confirmed`,
          icon: CalendarCheck2,
          color: "text-violet-600 bg-violet-50",
          href: "/interviews",
        },
      ]
    : [];

  const indeedGoalPct = Math.min(100, Math.round(((metrics?.liveIndeedJobs ?? 0) / 3) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Centralized HR Recruitment Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live database metrics — strictly zero dummy data. Every count reflects real records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/reports"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            Final Report & Exports
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Compliance & Provider Status Bar */}
      {settings && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-blue-600" />
              Safety Gates:
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  settings.compliance.allowThirdPartyAi ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              External AI:{" "}
              <strong>{settings.compliance.allowThirdPartyAi ? "Enabled" : "Locked (Local Rubric)"}</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  settings.compliance.allowLiveCalling ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              Live Calling:{" "}
              <strong>
                {settings.compliance.allowLiveCalling ? "Enabled" : "Locked (Dry-Run / Approved Test Only)"}
              </strong>
            </span>
            <span className="text-slate-500">
              DB: <strong className="text-slate-700 uppercase">{settings.databaseEngine}</strong> • IST:{" "}
              <strong className="text-slate-700">{settings.istNow.formatted}</strong>
            </span>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            {[
              ["Grok", settings.providers.grokConfigured],
              ["Twilio", settings.providers.twilioConfigured],
              ["ElevenLabs", settings.providers.elevenlabsConfigured],
              ["n8n", settings.providers.n8nConfigured],
            ].map(([name, ok]) => (
              <span
                key={String(name)}
                className={`rounded-full px-2.5 py-0.5 font-medium border ${
                  ok
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-slate-50 text-slate-500 border-slate-200"
                }`}
              >
                {name}: {ok ? "Key set" : "Not set"}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Link
              key={k.label}
              href={k.href}
              className="group rounded-xl border border-slate-200 bg-white p-5 hover:border-blue-300 hover:shadow-sm transition-all"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs font-medium text-slate-500">{k.label}</div>
                  <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                    {k.value}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{k.sub}</div>
                </div>
                <div className={`rounded-lg p-2.5 ${k.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Task Assignment Checklist + Funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Assignment Execution Progress (Tasks 1–5)
            </h2>
            <span className="text-[11px] text-slate-500">ITECHSERV Checklist</span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-medium text-slate-800">
                  Task 1 — Indeed Job Postings (Minimum 3 Live)
                </span>
                <span className="font-semibold text-slate-700">
                  {metrics?.liveIndeedJobs ?? 0} / 3
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all"
                  style={{ width: `${indeedGoalPct}%` }}
                />
              </div>
            </div>

            {[
              {
                label: "Task 2 — Applications Categorised",
                done: (metrics?.totalApplications ?? 0) > 0 && (metrics?.pendingScreening ?? 0) === 0,
                detail: `${(metrics?.totalApplications ?? 0) - (metrics?.pendingScreening ?? 0)} of ${metrics?.totalApplications ?? 0} categorised`,
                href: "/candidates",
              },
              {
                label: "Task 3 — Deduplicated Shortlist Built",
                done: (metrics?.shortlistedCandidates ?? 0) > 0,
                detail: `${metrics?.shortlistedCandidates ?? 0} shortlisted • ${metrics?.onHoldCandidates ?? 0} on hold`,
                href: "/candidates",
              },
              {
                label: "Task 4 — Calling Workflow Tested with Safeguards",
                done: (metrics?.callsCompleted ?? 0) > 0 || (metrics?.callsBlocked ?? 0) > 0,
                detail: `${metrics?.callsCompleted ?? 0} completed • ${metrics?.callsBlocked ?? 0} gate-blocked`,
                href: "/calling",
              },
              {
                label: "Task 5 — Interviews Scheduled & Confirmed",
                done: (metrics?.interviewsConfirmed ?? 0) > 0,
                detail: `${metrics?.interviewsScheduled ?? 0} scheduled • ${metrics?.interviewsConfirmed ?? 0} confirmed`,
                href: "/interviews",
              },
            ].map((row) => (
              <Link
                key={row.label}
                href={row.href}
                className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2.5 hover:bg-slate-50"
              >
                <div className="flex items-center gap-2.5">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      row.done ? "text-emerald-600" : "text-slate-300"
                    }`}
                  />
                  <span className="font-medium text-slate-800">{row.label}</span>
                </div>
                <span className="text-slate-500">{row.detail}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* Category & Call Outcome Summary */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Category-Wise Applicant Summary (Task 2)
            </h2>
            {metrics && Object.keys(metrics.categoryCounts).length > 0 ? (
              <div className="space-y-2">
                {Object.entries(metrics.categoryCounts).map(([cat, count]) => {
                  const pct =
                    metrics.totalApplications > 0
                      ? Math.round((count / metrics.totalApplications) * 100)
                      : 0;
                  return (
                    <div key={cat} className="flex items-center gap-3 text-xs">
                      <div className="w-36 shrink-0">
                        <StatusBadge value={cat} />
                      </div>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="w-16 text-right font-medium text-slate-700">
                        {count} ({pct}%)
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                No applicants yet. Create a job posting and upload real resumes or an official Indeed CSV export.
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Funnel Conversion Rates
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {[
                ["Shortlist", metrics?.conversionRates.shortlistRate ?? 0],
                ["Call Connect", metrics?.conversionRates.connectRate ?? 0],
                ["Interest", metrics?.conversionRates.interestRate ?? 0],
                ["Interview", metrics?.conversionRates.interviewRate ?? 0],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-lg bg-slate-50 p-3">
                  <div className="text-lg font-bold text-slate-900">{val}%</div>
                  <div className="text-[11px] text-slate-500">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity / Audit Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Activity className="h-4 w-4 text-slate-500" />
            Recent Activity & Audit Log
          </h2>
          <Link href="/reports" className="text-xs text-blue-600 hover:underline">
            View full log
          </Link>
        </div>
        {metrics && metrics.recentAudit.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {metrics.recentAudit.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between py-2.5 text-xs gap-1"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 shrink-0">
                    {entry.action}
                  </span>
                  <span className="text-slate-700 truncate">{entry.details}</span>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {new Date(entry.createdAt).toLocaleString("en-IN", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 py-4 text-center">
            No activity recorded yet. All actions (jobs, uploads, scoring, opt-outs, calls, interviews) are logged automatically.
          </p>
        )}
      </div>
    </div>
  );
}
