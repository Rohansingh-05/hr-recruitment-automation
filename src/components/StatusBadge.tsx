"use client";

const COLOR_MAP: Record<string, string> = {
  // Job statuses
  Live: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Approved: "bg-blue-50 text-blue-700 border-blue-200",
  Draft: "bg-slate-100 text-slate-700 border-slate-200",
  Paused: "bg-amber-50 text-amber-700 border-amber-200",
  Closed: "bg-rose-50 text-rose-700 border-rose-200",
  // Categories
  "Relevant/Suitable": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Partially Relevant": "bg-amber-50 text-amber-700 border-amber-200",
  "Not Relevant": "bg-rose-50 text-rose-700 border-rose-200",
  Experienced: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Fresher: "bg-sky-50 text-sky-700 border-sky-200",
  "Incomplete Profile": "bg-slate-100 text-slate-600 border-slate-300",
  Unreviewed: "bg-slate-100 text-slate-600 border-slate-200",
  // Shortlist
  Shortlisted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "On Hold": "bg-amber-50 text-amber-700 border-amber-200",
  "Not Shortlisted": "bg-rose-50 text-rose-700 border-rose-200",
  Pending: "bg-slate-100 text-slate-600 border-slate-200",
  // Consent
  Granted: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Revoked: "bg-rose-50 text-rose-700 border-rose-200",
  // Calls
  Interested: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Answered: "bg-blue-50 text-blue-700 border-blue-200",
  "Callback Requested": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "No Answer": "bg-amber-50 text-amber-700 border-amber-200",
  Busy: "bg-amber-50 text-amber-700 border-amber-200",
  "Not Interested": "bg-slate-100 text-slate-700 border-slate-300",
  "Invalid Number": "bg-rose-50 text-rose-700 border-rose-200",
  "Opted Out": "bg-rose-100 text-rose-800 border-rose-300",
  Blocked: "bg-rose-100 text-rose-800 border-rose-300",
  Initiated: "bg-sky-50 text-sky-700 border-sky-200",
  Failed: "bg-rose-50 text-rose-700 border-rose-200",
  // Interviews
  Scheduled: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Completed: "bg-emerald-100 text-emerald-800 border-emerald-300",
  "Confirmation Pending": "bg-amber-50 text-amber-700 border-amber-200",
  Rescheduled: "bg-indigo-50 text-indigo-700 border-indigo-200",
  "No Response": "bg-slate-100 text-slate-700 border-slate-300",
  Declined: "bg-rose-50 text-rose-700 border-rose-200",
  // Priority
  High: "bg-rose-50 text-rose-700 border-rose-200",
  Medium: "bg-amber-50 text-amber-700 border-amber-200",
  Low: "bg-slate-100 text-slate-600 border-slate-200",
};

export function StatusBadge({ value }: { value: string }) {
  const cls = COLOR_MAP[value] ?? "bg-slate-100 text-slate-700 border-slate-200";
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium ${cls}`}
    >
      {value}
    </span>
  );
}
