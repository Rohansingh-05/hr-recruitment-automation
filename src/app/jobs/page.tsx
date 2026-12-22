"use client";

import { useEffect, useState } from "react";
import {
  Briefcase,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  EMPLOYMENT_TYPES,
  JOB_STATUSES,
  WORK_MODES,
  type JobRecord,
  type JobStatus,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";

const EMPTY_FORM = {
  title: "",
  department: "Engineering",
  description: "",
  responsibilities: "",
  mustHaveSkills: "",
  niceToHaveSkills: "",
  qualifications: "",
  experienceMin: "0",
  experienceMax: "3",
  location: "",
  workMode: "Onsite",
  employmentType: "Full-time",
  salaryMin: "",
  salaryMax: "",
  salaryCurrency: "INR",
  keywords: "",
  sourcePortal: "Indeed",
  indeedUrl: "",
  indeedRefId: "",
  status: "Draft",
  owner: "HR Team",
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<JobRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/jobs", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setJobs(data.jobs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError("");
    setShowForm(true);
  }

  function openEdit(job: JobRecord) {
    setEditingId(job.id);
    setForm({
      title: job.title,
      department: job.department,
      description: job.description,
      responsibilities: job.responsibilities,
      mustHaveSkills: job.mustHaveSkills.join(", "),
      niceToHaveSkills: job.niceToHaveSkills.join(", "),
      qualifications: job.qualifications,
      experienceMin: String(job.experienceMin),
      experienceMax: String(job.experienceMax),
      location: job.location,
      workMode: job.workMode,
      employmentType: job.employmentType,
      salaryMin: job.salaryMin !== null ? String(job.salaryMin) : "",
      salaryMax: job.salaryMax !== null ? String(job.salaryMax) : "",
      salaryCurrency: job.salaryCurrency,
      keywords: job.keywords.join(", "),
      sourcePortal: job.sourcePortal,
      indeedUrl: job.indeedUrl,
      indeedRefId: job.indeedRefId,
      status: job.status,
      owner: job.owner,
    });
    setError("");
    setShowForm(true);
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...form,
        experienceMin: Number(form.experienceMin),
        experienceMax: Number(form.experienceMax),
        salaryMin: form.salaryMin ? Number(form.salaryMin) : null,
        salaryMax: form.salaryMax ? Number(form.salaryMax) : null,
      };
      const res = await fetch(editingId ? `/api/jobs/${editingId}` : "/api/jobs", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save job");
        return;
      }
      setShowForm(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function quickStatus(jobId: string, status: JobStatus) {
    await fetch(`/api/jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  }

  async function removeJob(jobId: string, title: string) {
    if (!confirm(`Delete "${title}" and its linked records?`)) return;
    await fetch(`/api/jobs/${jobId}`, { method: "DELETE" });
    await load();
  }

  const liveIndeedCount = jobs.filter(
    (j) => j.status === "Live" && j.sourcePortal.toLowerCase().includes("indeed")
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Job Postings & Indeed Tracker
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Task 1 — Publish at least 3 accurate, approved vacancies on Indeed with links & status.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/export/jobs"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Tracker CSV
          </a>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Job Posting
          </button>
        </div>
      </div>

      {/* Goal indicator */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs">
          <span className="font-semibold text-slate-800">Indeed Assignment Goal:</span>{" "}
          <span className="text-slate-600">
            {liveIndeedCount} of 3 minimum live Indeed postings recorded
          </span>
        </div>
        <div className="w-full sm:w-64 h-2.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              liveIndeedCount >= 3 ? "bg-emerald-500" : "bg-blue-600"
            }`}
            style={{ width: `${Math.min(100, (liveIndeedCount / 3) * 100)}%` }}
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-400">
          Loading job postings...
        </div>
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No job postings yet"
          description="Create your real, approved job descriptions here and log their Indeed posting links and reference IDs once published via your approved Indeed employer account."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Create First Job Posting
            </button>
          }
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Code / Role</th>
                  <th className="px-4 py-3 font-semibold">Location & Mode</th>
                  <th className="px-4 py-3 font-semibold">Salary</th>
                  <th className="px-4 py-3 font-semibold">Portal / Link</th>
                  <th className="px-4 py-3 font-semibold">Apps</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-mono text-[10px] text-slate-400">{job.jobCode}</div>
                      <div className="font-semibold text-slate-900">{job.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {job.department} • {job.experienceMin}–{job.experienceMax} yrs • {job.employmentType}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div>{job.location}</div>
                      <div className="text-[11px] text-slate-400">{job.workMode}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {job.salaryMin || job.salaryMax
                        ? `${job.salaryMin ?? "—"} – ${job.salaryMax ?? "—"} ${job.salaryCurrency}`
                        : "Not set"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-700">{job.sourcePortal}</div>
                      {job.indeedUrl ? (
                        <a
                          href={job.indeedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline"
                        >
                          View Posting <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : job.indeedRefId ? (
                        <div className="text-[11px] font-mono text-slate-500">{job.indeedRefId}</div>
                      ) : (
                        <div className="text-[11px] text-slate-400">No URL/Ref logged</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {job.applicationCount ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={job.status}
                        onChange={(e) => quickStatus(job.id, e.target.value as JobStatus)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700"
                      >
                        {JOB_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <div className="mt-1">
                        <StatusBadge value={job.status} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(job)}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        title="Edit job"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeJob(job.id, job.title)}
                        className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 ml-1"
                        title="Delete job"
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

      {/* Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? "Edit Job Posting" : "Create Job Posting"}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={submitForm} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Job Title *</label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g., Full Stack Developer (Node.js / React)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Department</label>
                  <input
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Job Description *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Clear, accurate overview of the role..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Must-Have Skills (comma-separated)
                  </label>
                  <input
                    value={form.mustHaveSkills}
                    onChange={(e) => setForm({ ...form, mustHaveSkills: e.target.value })}
                    placeholder="React, Node.js, PostgreSQL"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Keywords for Indeed SEO
                  </label>
                  <input
                    value={form.keywords}
                    onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                    placeholder="Next.js, REST API, TypeScript"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Location *</label>
                  <input
                    required
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="Bengaluru / Mumbai"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Work Mode</label>
                  <select
                    value={form.workMode}
                    onChange={(e) => setForm({ ...form, workMode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {WORK_MODES.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={form.employmentType}
                    onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {EMPLOYMENT_TYPES.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {JOB_STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Exp Min (yrs)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={form.experienceMin}
                    onChange={(e) => setForm({ ...form, experienceMin: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Exp Max (yrs)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={form.experienceMax}
                    onChange={(e) => setForm({ ...form, experienceMax: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Salary Min</label>
                  <input
                    type="number"
                    min="0"
                    value={form.salaryMin}
                    onChange={(e) => setForm({ ...form, salaryMin: e.target.value })}
                    placeholder="Approved min"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Salary Max</label>
                  <input
                    type="number"
                    min="0"
                    value={form.salaryMax}
                    onChange={(e) => setForm({ ...form, salaryMax: e.target.value })}
                    placeholder="Approved max"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Portal</label>
                  <input
                    value={form.sourcePortal}
                    onChange={(e) => setForm({ ...form, sourcePortal: e.target.value })}
                    placeholder="Indeed"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Indeed URL</label>
                  <input
                    value={form.indeedUrl}
                    onChange={(e) => setForm({ ...form, indeedUrl: e.target.value })}
                    placeholder="https://in.indeed.com/viewjob?jk=..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Indeed Ref ID</label>
                  <input
                    value={form.indeedRefId}
                    onChange={(e) => setForm({ ...form, indeedRefId: e.target.value })}
                    placeholder="Optional reference"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Create Posting"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
