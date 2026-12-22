import { getComplianceConfig } from "../compliance";

export interface ElevenLabsCallRequest {
  toNumber: string;
  candidateFirstName: string;
  jobTitle: string;
  applicationId: string;
}

/**
 * Initiates an ElevenLabs Conversational AI outbound call via Twilio integration.
 * Only called after the 5-point compliance gate passes AND org approval is set.
 */
export async function initiateElevenLabsOutboundCall(req: ElevenLabsCallRequest): Promise<{
  conversationId: string;
  callSid: string | null;
}> {
  const cfg = getComplianceConfig();
  if (!cfg.hasElevenLabsConfig) {
    throw new Error("ElevenLabs API key / Agent ID not configured.");
  }
  const phoneNumberId = process.env.ELEVENLABS_PHONE_NUMBER_ID;
  if (!phoneNumberId) {
    throw new Error("ELEVENLABS_PHONE_NUMBER_ID is required for Twilio outbound integration.");
  }

  const res = await fetch(
    "https://api.elevenlabs.io/v1/convai/twilio/outbound-call",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "xi-api-key": process.env.ELEVENLABS_API_KEY!,
      },
      body: JSON.stringify({
        agent_id: process.env.ELEVENLABS_AGENT_ID!,
        agent_phone_number_id: phoneNumberId,
        to_number: req.toNumber,
        conversation_initiation_client_data: {
          dynamic_variables: {
            candidate_first_name: req.candidateFirstName,
            job_title: req.jobTitle,
            application_id: req.applicationId,
            opt_out_instruction:
              "Say STOP or press 9 anytime to opt out, or ask for a human recruiter callback.",
          },
        },
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`ElevenLabs outbound call failed (${res.status}): ${await res.text()}`);
  }

  const data = (await res.json()) as {
    conversation_id?: string;
    callSid?: string;
  };
  return {
    conversationId: data.conversation_id ?? "",
    callSid: data.callSid ?? null,
  };
}
