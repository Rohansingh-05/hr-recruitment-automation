"use client";

import { useEffect, useState } from "react";
import { CalendarCheck2, Download, Plus, Trash2, X } from "lucide-react";
import {
  INTERVIEW_MODES,
  INTERVIEW_STATUSES,
  type ApplicationRecord,
  type InterviewRecord,
  type InterviewStatus,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState } from "@/components/EmptyState";

export default function InterviewsPage() {
  const [interviews, setInterviews] = useState<InterviewRecord[]>([]);
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    applicationId: "",
    scheduledAt: "",
    mode: "Video",
    venueOrLink: "",
    interviewer: "",
    status: "Confirmation Pending",
    confirmationSent: true,
    notes: "",
  });

  async function load() {
    const [iRes, aRes] = await Promise.all([
      fetch("/api/interviews", { cache: "no-store" }),
      fetch("/api/candidates", { cache: "no-store" }),
    ]);
    if (iRes.ok) {
      const id = await iRes.json();
      setInterviews(id.interviews ?? []);
    }
    if (aRes.ok) {
      const ad = await aRes.json();
      const list = (ad.applications ?? []) as ApplicationRecord[];
      setApps(list);
      if (!form.applicationId && list[0]?.id) {
        setForm((f) => ({ ...f, applicationId: list[0].id }));
      }
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/interviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        timezone: "Asia/Kolkata",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to schedule interview");
      return;
    }
    setShowModal(false);
    setForm((f) => ({ ...f, scheduledAt: "", venueOrLink: "", interviewer: "", notes: "" }));
    await load();
  }

  async function changeStatus(id: string, status: InterviewStatus) {
    await fetch(`/api/interviews/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    await load();
  }

  async function remove(id: string) {
    if (!confirm("Delete this interview slot?")) return;
    await fetch(`/api/interviews/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Interview Scheduling & Confirmations
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Task 5 — Convert interested & eligible candidates into confirmed interview slots.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/api/export/interviews"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export Schedule CSV
          </a>
          <button
            type="button"
            disabled={apps.length === 0}
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Schedule Interview
          </button>
        </div>
      </div>

      {interviews.length === 0 ? (
        <EmptyState
          icon={CalendarCheck2}
          title="No interviews scheduled yet"
          description="Schedule interested shortlisted candidates with date/time (IST), mode, venue or meeting link, and interviewer contact details."
        />
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Candidate & Contact</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Date / Time (IST)</th>
                  <th className="px-4 py-3 font-semibold">Mode & Venue / Link</th>
                  <th className="px-4 py-3 font-semibold">Interviewer</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {interviews.map((iv) => (
                  <tr key={iv.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{iv.candidateName}</div>
                      <div className="text-[11px] text-slate-500">
                        {iv.candidateEmail || "No email"} • {iv.candidatePhone || "No phone"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{iv.jobTitle}</td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {new Date(iv.scheduledAt).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{iv.mode}</div>
                      <div className="text-[11px] text-blue-600 truncate max-w-[200px]">
                        {iv.venueOrLink}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{iv.interviewer}</td>
                    <td className="px-4 py-3">
                      <select
                        value={iv.status}
                        onChange={(e) => changeStatus(iv.id, e.target.value as InterviewStatus)}
                        className="rounded border border-slate-200 px-2 py-1 text-[11px]"
                      >
                        {INTERVIEW_STATUSES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                      <div className="mt-1">
                        <StatusBadge value={iv.status} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => remove(iv.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">Schedule Interview</h2>
              <button type="button" onClick={() => setShowModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            {error && (
              <div className="mb-3 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}
            <form onSubmit={submit} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Candidate *</label>
                <select
                  required
                  value={form.applicationId}
                  onChange={(e) => setForm({ ...form, applicationId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.candidate?.fullName} — {a.jobTitle} ({a.shortlistStatus})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Date & Time *</label>
                  <input
                    required
                    type="datetime-local"
                    value={form.scheduledAt}
                    onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Mode</label>
                  <select
                    value={form.mode}
                    onChange={(e) => setForm({ ...form, mode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {INTERVIEW_MODES.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Venue or Meeting Link *
                </label>
                <input
                  required
                  value={form.venueOrLink}
                  onChange={(e) => setForm({ ...form, venueOrLink: e.target.value })}
                  placeholder="https://meet.google.com/... or Office Address"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Interviewer *</label>
                  <input
                    required
                    value={form.interviewer}
                    onChange={(e) => setForm({ ...form, interviewer: e.target.value })}
                    placeholder="Name & designation"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Initial Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {INTERVIEW_STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
              <textarea
                rows={2}
                placeholder="Notes or prep instructions..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <label className="flex items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  checked={form.confirmationSent}
                  onChange={(e) => setForm({ ...form, confirmationSent: e.target.checked })}
                />
                Confirmation sent & acknowledgement requested
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
                >
                  Save Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
