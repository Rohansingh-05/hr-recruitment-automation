# TalentFlow AI — Setup & Compliance Guide

## 1. Quick Start (Local, Zero Dummy Data)

```bash
cd hr-recruitment-automation
cp .env.example .env.local
npm install
npm run test:compliance
npm run dev
```

Open `http://localhost:3000`. The app starts **completely empty** (zero dummy data) backed by a real persistent SQLite database (`data/recruitment.db`) with exact constraint parity to `database/postgres-schema.sql`.

## 2. Production Stack (PostgreSQL + n8n)

1. Start PostgreSQL and n8n (optional):
   ```bash
   docker compose up -d
   ```
   `database/postgres-schema.sql` initializes automatically on first start.
2. Import `n8n/recruitment-workflow.json` into n8n (`http://localhost:5678`) and set `HR_APP_BASE_URL` to your deployed app URL.

## 3. Mandatory Safety & Compliance Gates

| Env Variable | Default | Purpose |
| --- | --- | --- |
| `ALLOW_THIRD_PARTY_AI` | `false` | Blocks sending redacted resumes/transcripts to Grok API until written org approval |
| `ALLOW_LIVE_CALLING` | `false` | Blocks real PSTN outbound calls unless explicitly approved |
| `APPROVED_TEST_NUMBERS` | *(empty)* | Comma-separated E.164 Indian internal test numbers (`+91[6-9]\d{9}`) |
| `CALL_WINDOW_START_HOUR_IST` | `10` | Earliest allowed automated calling hour (IST) |
| `CALL_WINDOW_END_HOUR_IST` | `19` | Latest allowed automated calling hour (IST) |
| `MAX_CALL_ATTEMPTS` | `2` | Maximum call attempts before switching to async follow-up |
| `CALL_COOLDOWN_HOURS` | `4` | Minimum hours between retry attempts |

## 4. Built-in Legal & Technical Safeguards
- **Indeed Compliance:** Zero scraping or unauthorized bots — supports manual logging and official CSV exports.
- **Deduplication:** Normalized email + E.164 phone uniqueness constraints prevent duplicate candidate records; one candidate can hold multiple applications across jobs.
- **DPDP Act Minimization:** Direct PII (`fullName`, `email`, `phone`) is redacted before any approved Grok API request; resumes are stored outside `/public`.
- **Indian Telecom Safeguards:** Every call passes the 5-point server-side gate (`+91` regex, opt-out check, recorded consent, IST window, frequency/cooldown cap). Opt-outs propagate atomically to `candidates.do_not_call = 1`.
- **Webhook Security:** Twilio HMAC-SHA1 (`X-Twilio-Signature`) and ElevenLabs HMAC-SHA256 verification supported with idempotent updates via `provider_call_sid`.
