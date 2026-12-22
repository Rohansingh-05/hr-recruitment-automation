import { NextResponse } from "next/server";
import { getComplianceConfig, getCurrentIstTime } from "@/lib/compliance";
import { getDatabaseEngine } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getComplianceConfig();
  const ist = getCurrentIstTime();
  return NextResponse.json({
    databaseEngine: getDatabaseEngine(),
    istNow: ist,
    compliance: {
      allowThirdPartyAi: cfg.allowThirdPartyAi,
      allowLiveCalling: cfg.allowLiveCalling,
      approvedTestNumbersCount: cfg.approvedTestNumbers.length,
      callWindowStartHourIst: cfg.callWindowStartHourIst,
      callWindowEndHourIst: cfg.callWindowEndHourIst,
      maxCallAttempts: cfg.maxCallAttempts,
      callCooldownHours: cfg.callCooldownHours,
    },
    providers: {
      grokConfigured: cfg.hasGrokKey,
      twilioConfigured: cfg.hasTwilioConfig,
      elevenlabsConfigured: cfg.hasElevenLabsConfig,
      n8nConfigured: cfg.hasN8nWebhook,
    },
  });
}
