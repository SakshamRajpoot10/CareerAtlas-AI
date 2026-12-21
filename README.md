# CareerAtlas AI

> **Autonomous 12-agent AI recruitment intelligence & company discovery engine for India tech hiring.**

**CareerAtlas AI** runs automatically in the cloud on **Google Apps Script** and **Google Sheets**—discovering genuine technology companies across India (**MNCs, GCCs, IT Services & Consulting, Banking/FinTech Tech, Product Giants, and YC Startups**), verifying their official websites, career portals, company LinkedIn pages, current HR / Talent Acquisition profiles, publicly published recruitment emails, and entry-level India roles—and keeping your spreadsheet and Dashboard updated automatically every night.

---

## Key Features (v2.0 — Nightly Autonomous Upgrade)

- **Nightly Automated Window (`12:00 AM – 6:00 AM IST`)**: Runs every 10 minutes inside the night window (`36` batches/night) and stays quiet during the day so your sheet is ready every morning. Includes a daytime manual override menu item (`Run Discovery Batch Now (Ignore Night Window)`).
- **All-Company-Type Discovery**: Alternates evenly between:
  - **90+ Built-in India MNCs, GCCs, IT Services & Product Giants** (Capgemini, Accenture, TCS, Infosys, Wipro, Cognizant, HCLTech, LTIMindtree, Goldman Sachs, JPMorgan Chase, Microsoft, Adobe, Atlassian, Razorpay, PhonePe, etc.) — *0 Tavily credits*.
  - **Weekly-Cached YC OSS India Startups** (`all.json` filtered for active India startups, cached in Drive for 7 days) — *0 Tavily credits*.
  - **Authorized Web Search (Tavily)** across **24 Indian tech hubs** (Bengaluru-prioritized 3 out of 4 cycles) and **14 industries**.
- **Dual-Key Tavily Failover & 30-Day Budget Pacing**:
  - Supports `TAVILY_API_KEY` (primary) and optional `TAVILY_API_KEY_2` (secondary) stored **securely in Apps Script Script Properties** (never in source code or git).
  - Automatically splits the monthly quota (`1,000` credits/key) across 30 days (`33/day` single key, `~66/day` dual key), fails over automatically on `429`/`432`, and resets on the **1st of every month at 12:00 AM IST**.
- **Real-Time Multi-Tab Updates**:
  - **`Companies`**: Verified 7-column table (`A–G`) with fixed sequential serial indexing (auto-backfills any missing Column A serial numbers even if Row 1 header A is blank) and dynamic row-height auto-sizing.
  - **`HR profiles`**: Appends individually clickable LinkedIn `/in/` profiles (duplicate-safe).
  - **`Employer emails`**: Appends publicly published recruitment emails (duplicate-safe).
  - **`India roles`**: Appends entry-level / fresher / intern roles detected from Greenhouse, Lever, and career portals.
  - **`Dashboard`**: Real-time KPIs driven by live sheet formulas.
- **Zero-Credit Multi-Page Email & Website Verification**: Probes `/about`, `/contact`, `/contact-us`, `/about-us`, and `/careers` directly (decoding `mailto:` and `[at]` obfuscated addresses) before spending any search credit.
- **Self-Healing Queue & Network Resilience**:
  - Auto-recovers tasks stuck in `RESEARCHING` after any timeout/crash (`recoverStaleTasks`).
  - Auto-compacts finished tasks into a capped `seenKeys` map (`compactQueue`) to keep Drive JSON fast and tiny.
  - Per-domain HTTP `429` cooldown isolation and fast-fail third-party fetches so one rate-limiting website never stalls the pipeline.
  - Isolated `gemini_grounding` cooldown so normal Gemini JSON extraction stays healthy.

---

## Architecture (12-Agent Pipeline)

```mermaid
flowchart LR
    T["Nightly Trigger (12–6 AM IST)"] --> A1["Agent 01: Orchestrator"]
    A1 --> A2["Agent 02: Discovery (MNC + GCC + YC + Search)"]
    A2 --> A3["Agent 03: Identity & India Check"]
    A3 --> A4["Agent 04: Career & ATS Portal"]
    A3 --> A5["Agent 05: Company LinkedIn"]
    A3 --> A6["Agent 06: HR / Recruiter Research"]
    A4 --> A7["Agent 07: Multi-Page Email Extraction"]
    A7 --> A8["Agent 08: Email Validation (MX/Syntax)"]
    A4 --> A9["Agent 09: Entry-Level Job Check"]
    A5 & A6 & A8 & A9 --> A10["Agent 10: Deduplication"]
    A10 --> A11["Agent 11: QA & Security Gate"]
    A11 --> A12["Agent 12: Multi-Tab Sheets Writer"]
```

---

## Quick Setup (Your Own Google Sheet)

1. **Create or open your Google Sheet** with a `Companies` tab (and optional `HR profiles`, `Employer emails`, `India roles`, and `Dashboard` tabs).
2. **Set your Spreadsheet ID**:
   - In `src/config.js`, replace `'YOUR_SPREADSHEET_ID_HERE'` with the ID from your Google Sheet URL (`https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`).
3. **Configure Apps Script via `clasp`**:
   ```powershell
   npm install
   npx @google/clasp login
   npx @google/clasp create --type sheets --parentId "YOUR_SPREADSHEET_ID_HERE" --rootDir src
   npx @google/clasp push
   ```
4. **Add API Keys in Apps Script → Project Settings → Script Properties** *(never commit keys to git)*:
   | Property | Required | Description |
   |---|---|---|
   | `GEMINI_API_KEY` | Yes | Google AI Studio Gemini API key |
   | `TAVILY_API_KEY` | Yes | Primary Tavily Search API key |
   | `TAVILY_API_KEY_2` | Optional | Secondary Tavily key for automatic failover (`~66/day` combined) |
   | `NIGHT_WINDOW_ONLY` | Optional | Defaults to `true` (`12:00 AM – 6:00 AM IST`); set `false` for 24/7 |
   | `WINDOW_START_HOUR` / `WINDOW_END_HOUR` | Optional | Defaults to `0` and `6` (IST hours) |
   | `BATCH_SIZE` | Optional | Defaults to `2` companies per 10-min cycle |
5. **Install Cloud Triggers**: Open your Google Sheet → **Recruitment Intelligence → Install Automated Triggers** (sets 10-min discovery trigger + weekly Sunday 2:00 AM IST Drive backup).

---

## Testing & Operations

```powershell
# Run all 15 automated unit & integration tests
node --test tests/*.test.js

# Deploy updates to Google Apps Script
npx @google/clasp push
```

**Built-in Sheet Menu (`Recruitment Intelligence`)**:
- **Run Discovery Batch Now (Ignore Night Window)** — test immediately anytime during the day
- **Fix Missing Serial Numbers (Col A)** — backfill any missing serial numbers sequentially
- **Create Full Drive Backup Now** — snapshot the entire spreadsheet to private Google Drive
- **Install Automated Triggers** / **Pause Automation** / **Resume Automation**

---

## Documentation

- [Setup Guide](SETUP_GUIDE.md) · [Docs: Setup](docs/setup.md) · [Deployment](docs/deployment.md) · [User Guide](docs/user_guide.md) · [Troubleshooting](docs/troubleshooting.md) · [Project Report](PROJECT_REPORT.md)

## Security Note

- Zero API keys, `.clasp.json`, `.clasprc.json`, Drive folder IDs, or personal Spreadsheet IDs are committed to this repository.
- All secrets belong strictly in **Google Apps Script → Project Settings → Script Properties**.
