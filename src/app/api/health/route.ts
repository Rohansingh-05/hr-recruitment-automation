import { NextResponse } from "next/server";
import { getComplianceConfig } from "@/lib/compliance";
import { checkPostgresConnection, getDatabaseEngine } from "@/lib/db";

export async function GET() {
  const engine = getDatabaseEngine();
  const cfg = getComplianceConfig();
  const pgStatus = engine === "postgresql" ? await checkPostgresConnection() : null;

  return NextResponse.json({
    ok: true,
    databaseEngine: engine,
    postgres: pgStatus,
    compliance: {
      allowThirdPartyAi: cfg.allowThirdPartyAi,
      allowLiveCalling: cfg.allowLiveCalling,
      approvedTestNumbersCount: cfg.approvedTestNumbers.length,
      callWindowIst: `${cfg.callWindowStartHourIst}:00-${cfg.callWindowEndHourIst}:00`,
      maxCallAttempts: cfg.maxCallAttempts,
    },
    providersConfigured: {
      grok: cfg.hasGrokKey,
      twilio: cfg.hasTwilioConfig,
      elevenlabs: cfg.hasElevenLabsConfig,
      n8n: cfg.hasN8nWebhook,
    },
  });
}
