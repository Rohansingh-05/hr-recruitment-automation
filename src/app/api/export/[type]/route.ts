import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { buildCsv } from "@/lib/csv";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ type: string }> }
) {
  const { type } = await context.params;
  let filename = "export.csv";
  let csv = "";

  switch (type) {
    case "jobs": {
      filename = "01-indeed-posting-tracker.csv";
      const jobs = await db.listJobs();
      csv = buildCsv(
        [
          "Job Code",
          "Job Title",
          "Department",
          "Location",
          "Work Mode",
          "Employment Type",
          "Salary Range",
          "Source Portal",
          "Post Date",
          "Indeed URL / Ref",
          "Status",
          "Applications",
          "Owner",
        ],
        jobs.map((j) => [
          j.jobCode,
          j.title,
          j.department,
          j.location,
          j.workMode,
          j.employmentType,
          j.salaryMin || j.salaryMax ? `${j.salaryMin ?? ""}-${j.salaryMax ?? ""} ${j.salaryCurrency}` : "",
          j.sourcePortal,
          j.postedAt ? j.postedAt.slice(0, 10) : "",
          j.indeedUrl || j.indeedRefId,
          j.status,
          j.applicationCount ?? 0,
          j.owner,
        ])
      );
      break;
    }

    case "summary": {
      filename = "02-applicant-category-summary.csv";
      const metrics = await db.getDashboardMetrics();
      const rows = Object.entries(metrics.categoryCounts).map(([cat, count]) => [
        cat,
        count,
        metrics.totalApplications > 0
          ? `${((count / metrics.totalApplications) * 100).toFixed(1)}%`
          : "0%",
      ]);
      rows.push(["TOTAL", metrics.totalApplications, "100%"]);
      csv = buildCsv(["Applicant Category", "Count", "Share %"], rows);
      break;
    }

    case "candidates": {
      filename = "03-filtered-candidate-database.csv";
      const apps = await db.listApplications();
      csv = buildCsv(
        [
          "Candidate ID",
          "Job Code",
          "Role",
          "Full Name",
          "Email",
          "Phone (E.164)",
          "Location",
          "Experience (Yrs)",
          "Skills",
          "Education",
          "Expected Salary",
          "Availability",
          "Application Date",
          "Category",
          "Category Reason",
          "Score / 100",
          "Shortlist Status",
          "Priority",
          "Screening Remarks",
          "Consent Status",
          "Do Not Call",
        ],
        apps.map((a) => [
          a.candidateId,
          a.jobCode ?? "",
          a.jobTitle ?? "",
          a.candidate?.fullName ?? "",
          a.candidate?.email ?? "",
          a.candidate?.phoneE164 ?? a.candidate?.phoneRaw ?? "",
          a.candidate?.location ?? "",
          a.candidate?.experienceYears ?? "",
          (a.candidate?.skills ?? []).join("; "),
          a.candidate?.education ?? "",
          a.expectedSalary,
          a.availability,
          a.applicationDate.slice(0, 10),
          a.category,
          a.categoryReason,
          a.latestScore?.scoreTotal ?? "",
          a.shortlistStatus,
          a.shortlistPriority ?? "",
          a.screeningRemarks,
          a.candidate?.consentStatus ?? "Pending",
          a.candidate?.doNotCall ? "YES" : "NO",
        ])
      );
      break;
    }

    case "calls": {
      filename = "04-automated-calling-log.csv";
      const calls = await db.listCallLogs();
      csv = buildCsv(
        [
          "Call ID",
          "Candidate",
          "Role",
          "Phone (Masked)",
          "Provider",
          "Test Mode",
          "Attempt No",
          "Consent Verified",
          "Outcome",
          "Blocked Reason",
          "Opt-Out Flag",
          "Human Callback Flag",
          "Duration (s)",
          "Summary",
          "Next Action",
          "Timestamp",
        ],
        calls.map((c) => [
          c.id,
          c.candidateName ?? "",
          c.jobTitle ?? "",
          c.phoneMasked,
          c.provider,
          c.isTest ? "TEST" : "LIVE",
          c.attemptNo,
          c.consentVerified ? "YES" : "NO",
          c.outcome,
          c.blockedReason ?? "",
          c.optOutFlag ? "YES" : "NO",
          c.humanCallbackFlag ? "YES" : "NO",
          c.durationSec,
          c.summary,
          c.nextAction,
          c.startedAt,
        ])
      );
      break;
    }

    case "interviews": {
      filename = "05-interview-schedule.csv";
      const interviews = await db.listInterviews();
      csv = buildCsv(
        [
          "Interview ID",
          "Candidate Name",
          "Email",
          "Phone",
          "Role",
          "Date/Time (IST)",
          "Timezone",
          "Mode",
          "Venue / Meeting Link",
          "Interviewer",
          "Confirmation Sent",
          "Acknowledged At",
          "Status",
          "Notes",
        ],
        interviews.map((i) => [
          i.id,
          i.candidateName ?? "",
          i.candidateEmail ?? "",
          i.candidatePhone ?? "",
          i.jobTitle ?? "",
          i.scheduledAt,
          i.timezone,
          i.mode,
          i.venueOrLink,
          i.interviewer,
          i.confirmationSent ? "YES" : "NO",
          i.acknowledgedAt ?? "",
          i.status,
          i.notes,
        ])
      );
      break;
    }

    default:
      return NextResponse.json({ error: `Unknown export type: ${type}` }, { status: 400 });
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
