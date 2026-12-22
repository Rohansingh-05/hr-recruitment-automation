"use client";

import { useEffect, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  APPLICANT_CATEGORIES,
  CONSENT_STATUSES,
  PRIORITIES,
  SHORTLIST_STATUSES,
  type ApplicationRecord,
  type JobRecord,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";

export default function CandidatesPage() {
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [categorySummary, setCategorySummary] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [jobFilter, setJobFilter] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [shortlistFilter, setShortlistFilter] = useState("");
  const [search, setSearch] = useState("");

  const [showUpload, setShowUpload] = useState(false);
  const [showCsv, setShowCsv] = useState(false);
  const [selected, setSelected] = useState<ApplicationRecord | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [scoringId, setScoringId] = useState<string | null>(null);

  // Upload form
  const [uJobId, setUJobId] = useState("");
  const [uName, setUName] = useState("");
  const [uEmail, setUEmail] = useState("");
  const [uPhone, setUPhone] = useState("");
  const [uLocation, setULocation] = useState("");
  const [uExp, setUExp] = useState("");
  const [uSkills, setUSkills] = useState("");
  const [uConsent, setUConsent] = useState("Pending");
  const [uFile, setUFile] = useState<File | null>(null);
  const [uSubmitting, setUSubmitting] = useState(false);

  // CSV form
  const [csvJobId, setCsvJobId] = useState("");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvSubmitting, setCsvSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (jobFilter) sp.set("jobId", jobFilter);
      if (catFilter) sp.set("category", catFilter);
      if (shortlistFilter) sp.set("shortlistStatus", shortlistFilter);
      if (search) sp.set("search", search);

      const [jRes, cRes] = await Promise.all([
        fetch("/api/jobs", { cache: "no-store" }),
        fetch(`/api/candidates?${sp.toString()}`, { cache: "no-store" }),
      ]);
      if (jRes.ok) {
        const jd = await jRes.json();
        setJobs(jd.jobs ?? []);
        if (!uJobId && jd.jobs?.[0]?.id) setUJobId(jd.jobs[0].id);
        if (!csvJobId && jd.jobs?.[0]?.id) setCsvJobId(jd.jobs[0].id);
      }
      if (cRes.ok) {
        const cd = await cRes.json();
        setApps(cd.applications ?? []);
        setCategorySummary(cd.categorySummary ?? {});
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobFilter, catFilter, shortlistFilter]);

  async function handleResumeUpload(e: React.FormEvent) {
    e.preventDefault();
    setUSubmitting(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.set("jobId", uJobId);
      fd.set("fullName", uName);
      fd.set("email", uEmail);
      fd.set("phone", uPhone);
      fd.set("location", uLocation);
      fd.set("experienceYears", uExp);
      fd.set("skills", uSkills);
      fd.set("consentStatus", uConsent);
      if (uFile) fd.set("resume", uFile);

      const res = await fetch("/api/applications/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Upload failed" });
        return;
      }
      const dedupNote = data.duplicateApplication
        ? " (Consolidated into existing application for same job.)"
        : data.deduplicatedCandidate
          ? " (Matched existing candidate record — zero duplicate created.)"
          : "";
      setBanner({
        type: "ok",
        text: `Saved ${data.candidate?.fullName}${dedupNote}${
          data.warnings?.length ? ` Warnings: ${data.warnings.join(" ")}` : ""
        }`,
      });
      setShowUpload(false);
      setUName("");
      setUEmail("");
      setUPhone("");
      setULocation("");
      setUExp("");
      setUSkills("");
      setUFile(null);
      await load();
    } finally {
      setUSubmitting(false);
    }
  }

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    if (!csvFile) return;
    setCsvSubmitting(true);
    setBanner(null);
    try {
      const fd = new FormData();
      fd.set("jobId", csvJobId);
      fd.set("file", csvFile);
      const res = await fetch("/api/applications/import-csv", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "CSV import failed" });
        return;
      }
      setBanner({
        type: "ok",
        text: `Imported ${data.totalRows} rows: ${data.created} created, ${data.deduplicatedCandidates} deduplicated candidates, ${data.duplicateApplications} duplicate applications skipped, ${data.invalidPhones} invalid Indian phones flagged.`,
      });
      setShowCsv(false);
      setCsvFile(null);
      await load();
    } finally {
      setCsvSubmitting(false);
    }
  }

  async function runScoring(appId: string, useExternalAi: boolean) {
    setScoringId(appId);
    setBanner(null);
    try {
      const res = await fetch(`/api/applications/${appId}/score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useExternalAi }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Scoring failed" });
        return;
      }
      setBanner({
        type: "ok",
        text: `Scored ${data.score.scoreTotal}/100 (${data.score.recommendation}) — ${data.notice}`,
      });
      await load();
      if (selected?.id === appId) {
        const refreshed = await fetch(`/api/candidates`, { cache: "no-store" });
        if (refreshed.ok) {
          const d = await refreshed.json();
          const match = (d.applications as ApplicationRecord[]).find((a) => a.id === appId);
          if (match) setSelected(match);
        }
      }
    } finally {
      setScoringId(null);
    }
  }

  async function saveReview(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !selected.candidate) return;
    const res = await fetch(`/api/candidates/${selected.candidateId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        applicationId: selected.id,
        category: selected.category,
        categoryReason: selected.categoryReason,
        shortlistStatus: selected.shortlistStatus,
        shortlistPriority: selected.shortlistPriority,
        screeningRemarks: selected.screeningRemarks,
        expectedSalary: selected.expectedSalary,
        availability: selected.availability,
        consentStatus: selected.candidate.consentStatus,
        consentNote: selected.candidate.consentNote,
        doNotCall: selected.candidate.doNotCall,
      }),
    });
    if (res.ok) {
      setBanner({ type: "ok", text: `Updated screening record for ${selected.candidate.fullName}.` });
      setSelected(null);
      await load();
    } else {
      const d = await res.json();
      setBanner({ type: "err", text: d.error || "Update failed" });
    }
  }

  async function deleteCandidate(candidateId: string, name: string) {
    if (!confirm(`Delete candidate "${name}" and all linked applications?`)) return;
    await fetch(`/api/candidates/${candidateId}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Candidates, Parsing & AI Shortlisting
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Tasks 2 & 3 — Permitted intake only, auto-deduplication, category tags, and scored shortlists.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/export/candidates"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Filtered DB
          </a>
          <button
            type="button"
            onClick={() => setShowCsv(true)}
            disabled={jobs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Import Indeed CSV
          </button>
          <button
            type="button"
            onClick={() => setShowUpload(true)}
            disabled={jobs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Resume
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-start justify-between rounded-lg border px-4 py-3 text-xs ${
            banner.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Category summary chips */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(categorySummary).map(([cat, count]) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(catFilter === cat ? "" : cat)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              catFilter === cat
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {cat}
            <span className="rounded-full bg-slate-100 text-slate-700 px-1.5 py-0.2 text-[10px]">
              {count}
            </span>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl border border-slate-200 bg-white p-3 text-xs">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search name, email, phone, skills..."
            className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-2"
          />
        </div>
        <select
          value={jobFilter}
          onChange={(e) => setJobFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2"
        >
          <option value="">All Job Postings</option>
          {jobs.map((j) => (
            <option key={j.id} value={j.id}>
              {j.jobCode} — {j.title}
            </option>
          ))}
        </select>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2"
        >
          <option value="">All Categories</option>
          {APPLICANT_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          value={shortlistFilter}
          onChange={(e) => setShortlistFilter(e.target.value)}
          className="rounded-lg border border-slate-200 px-3 py-2"
        >
          <option value="">All Shortlist Statuses</option>
          {SHORTLIST_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
          Loading candidate database...
        </div>
      ) : apps.length === 0 ? (
        <EmptyState
          icon={Users}
          title={
            jobs.length === 0
              ? "Create a job posting first"
              : "No real candidate records yet"
          }
          description={
            jobs.length === 0
              ? "Go to Job Postings (Task 1) to create your approved job descriptions before collecting resumes."
              : "Upload real candidate resumes (PDF, DOCX, TXT) or import an official Indeed Employer CSV export. Duplicates are consolidated automatically."
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Candidate & Contact</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Score / 100</th>
                  <th className="px-4 py-3 font-semibold">Shortlist</th>
                  <th className="px-4 py-3 font-semibold">Consent / DNC</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {apps.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {app.candidate?.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {app.candidate?.email || "No email"} •{" "}
                        <span className={app.candidate?.phoneE164 ? "text-emerald-700" : "text-rose-600"}>
                          {app.candidate?.phoneE164 || app.candidate?.phoneRaw || "No phone"}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {app.candidate?.location || "Location N/A"} •{" "}
                        {app.candidate?.experienceYears ?? "?"} yrs •{" "}
                        {(app.candidate?.skills ?? []).slice(0, 4).join(", ") || "No skills"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{app.jobTitle}</div>
                      <div className="text-[10px] text-slate-400">{app.source}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={app.category} />
                      {app.categoryReason && (
                        <div className="text-[10px] text-slate-500 mt-1 max-w-[180px] truncate">
                          {app.categoryReason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {app.latestScore ? (
                        <div>
                          <div className="font-bold text-slate-900">
                            {app.latestScore.scoreTotal} / 100
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {app.latestScore.recommendation} ({app.latestScore.scoredBy})
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Not scored</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={app.shortlistStatus} />
                      {app.shortlistPriority && (
                        <div className="mt-1">
                          <StatusBadge value={app.shortlistPriority} />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={app.candidate?.consentStatus ?? "Pending"} />
                      {app.candidate?.doNotCall && (
                        <div className="mt-1">
                          <StatusBadge value="Opted Out" />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => runScoring(app.id, false)}
                        disabled={scoringId === app.id}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 mr-1"
                        title="Score locally (no external PII upload)"
                      >
                        <Sparkles className="h-3 w-3 text-blue-600" />
                        {scoringId === app.id ? "..." : "Score"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelected(app)}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 mr-1"
                      >
                        Review
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          deleteCandidate(app.candidateId, app.candidate?.fullName || "candidate")
                        }
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload Resume Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Upload Real Candidate Resume
              </h2>
              <button type="button" onClick={() => setShowUpload(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleResumeUpload} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Job Posting *</label>
                <select
                  required
                  value={uJobId}
                  onChange={(e) => setUJobId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.jobCode} — {j.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Resume File (PDF, DOCX, or TXT — max 10 MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => setUFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-lg border border-dashed border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Full Name (auto-parsed if blank)"
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  placeholder="Email (auto-parsed if blank)"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Indian Mobile (+91XXXXXXXXXX)"
                  value={uPhone}
                  onChange={(e) => setUPhone(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  placeholder="Location"
                  value={uLocation}
                  onChange={(e) => setULocation(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="Experience (years)"
                  value={uExp}
                  onChange={(e) => setUExp(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
                <select
                  value={uConsent}
                  onChange={(e) => setUConsent(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                >
                  {CONSENT_STATUSES.map((c) => (
                    <option key={c} value={c}>
                      Call Consent: {c}
                    </option>
                  ))}
                </select>
              </div>
              <input
                placeholder="Additional skills (comma-separated)"
                value={uSkills}
                onChange={(e) => setUSkills(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uSubmitting}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-60"
                >
                  {uSubmitting ? "Parsing..." : "Parse & Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {showCsv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Import Official Indeed CSV Export
              </h2>
              <button type="button" onClick={() => setShowCsv(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Accepted columns: Name, Email, Phone, Location, Skills, Experience, Education, Expected Salary, Availability, Consent. Duplicates are consolidated automatically.
            </p>
            <form onSubmit={handleCsvImport} className="space-y-3 text-xs">
              <select
                required
                value={csvJobId}
                onChange={(e) => setCsvJobId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.jobCode} — {j.title}
                  </option>
                ))}
              </select>
              <input
                type="file"
                required
                accept=".csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-lg border border-dashed border-slate-300 px-3 py-2"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCsv(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={csvSubmitting}
                  className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white disabled:opacity-60"
                >
                  {csvSubmitting ? "Importing..." : "Import CSV"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review Drawer */}
      {selected && selected.candidate && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {selected.candidate.fullName}
                </h2>
                <p className="text-xs text-slate-500">
                  {selected.jobTitle} • {selected.candidate.email || "No email"} •{" "}
                  {selected.candidate.phoneE164 || selected.candidate.phoneRaw || "No phone"}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {/* Scoring Panel */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Scoring Breakdown (0–100)</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => runScoring(selected.id, false)}
                    className="rounded bg-white border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Local Rubric
                  </button>
                  <button
                    type="button"
                    onClick={() => runScoring(selected.id, true)}
                    className="rounded bg-blue-600 px-2.5 py-1 font-medium text-white hover:bg-blue-700"
                  >
                    Grok API (Gated)
                  </button>
                </div>
              </div>
              {selected.latestScore ? (
                <div className="space-y-2">
                  <div className="text-2xl font-bold text-slate-900">
                    {selected.latestScore.scoreTotal}/100{" "}
                    <span className="text-xs font-medium text-slate-500">
                      • {selected.latestScore.recommendation} ({selected.latestScore.modelVersion})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                    <div>Skills: {selected.latestScore.breakdown.skillsMatch}/40</div>
                    <div>Experience: {selected.latestScore.breakdown.experienceFit}/25</div>
                    <div>Education: {selected.latestScore.breakdown.educationCerts}/10</div>
                    <div>Role/Loc: {selected.latestScore.breakdown.roleLocationSalaryFit}/15</div>
                    <div>Completeness: {selected.latestScore.breakdown.profileCompleteness}/10</div>
                  </div>
                  {selected.latestScore.strengths.length > 0 && (
                    <div>
                      <span className="font-semibold text-emerald-700">Strengths:</span>{" "}
                      {selected.latestScore.strengths.join("; ")}
                    </div>
                  )}
                  {selected.latestScore.missingSkills.length > 0 && (
                    <div>
                      <span className="font-semibold text-amber-700">Missing Skills:</span>{" "}
                      {selected.latestScore.missingSkills.join(", ")}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-slate-500">Not scored yet. Run Local Rubric (zero external upload) or approved Grok API.</p>
              )}
            </div>

            <form onSubmit={saveReview} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Applicant Category</label>
                  <select
                    value={selected.category}
                    onChange={(e) =>
                      setSelected({
                        ...selected,
                        category: e.target.value as ApplicationRecord["category"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {APPLICANT_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Shortlist Status</label>
                  <select
                    value={selected.shortlistStatus}
                    onChange={(e) =>
                      setSelected({
                        ...selected,
                        shortlistStatus: e.target.value as ApplicationRecord["shortlistStatus"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {SHORTLIST_STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={selected.shortlistPriority ?? ""}
                    onChange={(e) =>
                      setSelected({
                        ...selected,
                        shortlistPriority: (e.target.value || null) as ApplicationRecord["shortlistPriority"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="">None</option>
                    {PRIORITIES.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Consent Status</label>
                  <select
                    value={selected.candidate.consentStatus}
                    onChange={(e) =>
                      setSelected({
                        ...selected,
                        candidate: {
                          ...selected.candidate!,
                          consentStatus: e.target.value as NonNullable<ApplicationRecord["candidate"]>["consentStatus"],
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {CONSENT_STATUSES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Job-Related Category Reason
                </label>
                <input
                  value={selected.categoryReason}
                  onChange={(e) => setSelected({ ...selected, categoryReason: e.target.value })}
                  placeholder="Skills, experience, location, availability, or salary fit..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Expected salary"
                  value={selected.expectedSalary}
                  onChange={(e) => setSelected({ ...selected, expectedSalary: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  placeholder="Availability / Notice period"
                  value={selected.availability}
                  onChange={(e) => setSelected({ ...selected, availability: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Screening Remarks</label>
                <textarea
                  rows={3}
                  value={selected.screeningRemarks}
                  onChange={(e) => setSelected({ ...selected, screeningRemarks: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <label className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2 text-rose-800">
                <input
                  type="checkbox"
                  checked={selected.candidate.doNotCall}
                  onChange={(e) =>
                    setSelected({
                      ...selected,
                      candidate: { ...selected.candidate!, doNotCall: e.target.checked },
                    })
                  }
                />
                Flag Do Not Call / Opted Out (immediately blocks all automated calling)
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
                >
                  Save Screening Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
