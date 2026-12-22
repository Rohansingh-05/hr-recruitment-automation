import { sqliteDb } from "./sqlite";
import { postgresDb } from "./postgres-repo";
import { checkPostgresConnection } from "./postgres";

export function getDatabaseEngine(): "sqlite" | "postgresql" {
  const url = process.env.DATABASE_URL?.trim() ?? "";
  return url.startsWith("postgres://") || url.startsWith("postgresql://")
    ? "postgresql"
    : "sqlite";
}

/**
 * Unified async DB facade.
 * Automatically switches from local SQLite (data/recruitment.db) to full PostgreSQL
 * the moment DATABASE_URL=postgresql://... is configured!
 */
export const db = {
  logAudit: async (...args: Parameters<typeof sqliteDb.logAudit>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.logAudit(...args)
      : sqliteDb.logAudit(...args),

  listAuditLogs: async (...args: Parameters<typeof sqliteDb.listAuditLogs>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.listAuditLogs(...args)
      : sqliteDb.listAuditLogs(...args),

  listJobs: async () =>
    getDatabaseEngine() === "postgresql" ? postgresDb.listJobs() : sqliteDb.listJobs(),

  getJob: async (id: string) =>
    getDatabaseEngine() === "postgresql" ? postgresDb.getJob(id) : sqliteDb.getJob(id),

  createJob: async (...args: Parameters<typeof sqliteDb.createJob>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.createJob(...args)
      : sqliteDb.createJob(...args),

  updateJob: async (...args: Parameters<typeof sqliteDb.updateJob>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.updateJob(...args)
      : sqliteDb.updateJob(...args),

  deleteJob: async (id: string) =>
    getDatabaseEngine() === "postgresql" ? postgresDb.deleteJob(id) : sqliteDb.deleteJob(id),

  upsertCandidateWithApplication: async (
    ...args: Parameters<typeof sqliteDb.upsertCandidateWithApplication>
  ) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.upsertCandidateWithApplication(...args)
      : sqliteDb.upsertCandidateWithApplication(...args),

  getCandidate: async (id: string) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.getCandidate(id)
      : sqliteDb.getCandidate(id),

  updateCandidateAndApplication: async (
    ...args: Parameters<typeof sqliteDb.updateCandidateAndApplication>
  ) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.updateCandidateAndApplication(...args)
      : sqliteDb.updateCandidateAndApplication(...args),

  deleteCandidate: async (id: string) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.deleteCandidate(id)
      : sqliteDb.deleteCandidate(id),

  listApplications: async (...args: Parameters<typeof sqliteDb.listApplications>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.listApplications(...args)
      : sqliteDb.listApplications(...args),

  getApplication: async (id: string) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.getApplication(id)
      : sqliteDb.getApplication(id),

  saveAiScore: async (...args: Parameters<typeof sqliteDb.saveAiScore>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.saveAiScore(...args)
      : sqliteDb.saveAiScore(...args),

  listCallLogs: async (...args: Parameters<typeof sqliteDb.listCallLogs>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.listCallLogs(...args)
      : sqliteDb.listCallLogs(...args),

  recordCallLog: async (...args: Parameters<typeof sqliteDb.recordCallLog>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.recordCallLog(...args)
      : sqliteDb.recordCallLog(...args),

  upsertCallStatusBySid: async (...args: Parameters<typeof sqliteDb.upsertCallStatusBySid>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.upsertCallStatusBySid(...args)
      : sqliteDb.upsertCallStatusBySid(...args),

  listInterviews: async () =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.listInterviews()
      : sqliteDb.listInterviews(),

  createInterview: async (...args: Parameters<typeof sqliteDb.createInterview>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.createInterview(...args)
      : sqliteDb.createInterview(...args),

  updateInterview: async (...args: Parameters<typeof sqliteDb.updateInterview>) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.updateInterview(...args)
      : sqliteDb.updateInterview(...args),

  deleteInterview: async (id: string) =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.deleteInterview(id)
      : sqliteDb.deleteInterview(id),

  getDashboardMetrics: async () =>
    getDatabaseEngine() === "postgresql"
      ? postgresDb.getDashboardMetrics()
      : sqliteDb.getDashboardMetrics(),
};

export { checkPostgresConnection };
