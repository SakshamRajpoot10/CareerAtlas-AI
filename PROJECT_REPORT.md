# CareerAtlas AI — Final Project Report

**Project Status:** Deployed & Operational on Google Cloud (Apps Script + Google Sheets)  
**Date:** 17 December 2026  
**Owner:** Saksham Rajpoot  

---

## 1. Summary & Introduction

Finding genuine entry-level software engineering opportunities in India (0–2 years of experience, fresher roles, internships, and Graduate Engineer Trainee programs) requires tracking hundreds of companies, verifying their real career portals, identifying current HR/Talent Acquisition contacts, and finding publicly published recruitment emails—while avoiding outdated links, fake directories, and duplicate entries.

This project solves that problem by building a **fully automated, cloud-hosted Recruitment Intelligence System**. Instead of manual research or running scripts on a personal laptop, the system runs automatically on **Google's cloud servers** on a schedule, discovers new companies across Indian tech hubs, verifies every detail against strict quality rules, and updates your master Google Spreadsheet safely.

---

## 2. What Was Developed & Delivered

### A. Live Google Spreadsheet Integration & Migration
- **Connected Spreadsheet**: `India Tech Hiring | Companies, HR Contacts and Jobs` (`1V-QTd0kmORa6i-UGBTS8lKi2muDznZ_cp39K6YafcOI`)
- **Automated Pre-Migration Backup**: Before touching a single cell, the system created a complete private JSON backup of all 8 worksheets in Google Drive (`Recruitment_Intelligence_Private_Data/backup_2026-12-17T08-02-52-893Z.json`), plus an initial local `.xlsx` export.
- **Schema Consolidation**: Migrated all **217 existing companies** from the legacy 20-column layout (with spacer columns and multi-row headers) into the clean **14-column (`A–N`) structure**:
  - `Serial number`, `Company name`, `Official company website`, `Official career portal`, `Company LinkedIn profile`, `HR LinkedIn profile 1..7` (dynamically expandable if >7 recruiters are found), `Company recruitment emails`, and `Individual HR professional emails`.
- **Usability & Formatting**: Froze Row 1, enabled column filters across `A–N`, converted URLs into clickable hyperlinks with recruiter names as labels, merged multiple emails onto separate lines, preserved legacy research notes in cell notes, and added a custom **Recruitment Intelligence** menu right inside Google Sheets.

### B. The 12-Agent Cloud Architecture (`src/`)
We built **19 modular JavaScript files** implementing 12 specialized agents coordinated by a deterministic orchestrator:

1. **Agent 01 — Master Orchestrator (`orchestrator.js`)**: Controls each run using execution locks (`LockService`) to prevent overlapping runs, enforces a 4.5-minute safety timer (under Apps Script's 6-minute limit), processes companies in batches, and logs execution summaries.
2. **Agent 02 — Company Discovery (`discovery.js`)**: Rotates systematically across 24 Indian tech hubs (Bengaluru, Hyderabad, Pune, Gurugram, Noida, Delhi, Chennai, Mumbai, etc.) and 14 industries using Tavily Search, Gemini structured extraction, and a deterministic fallback + YC OSS India directory.
3. **Agent 03 — Company Verification (`company_verification.js`)**: Confirms the company is real, rejects parked/for-sale domains, and verifies documented India office/hiring presence.
4. **Agent 04 — Career Portal Research (`career_research.js`)**: Extracts career links from official websites and validates public ATS boards (Greenhouse, Lever, Ashby, Workday, SmartRecruiters) without guessing unverified URLs.
5. **Agent 05 — Company LinkedIn Research (`linkedin_research.js`)**: Locates official company LinkedIn pages from website links and authorized search results without bypassing LinkedIn login or anti-bot controls.
6. **Agent 06 — Recruiter Research (`recruiter_research.js`)**: Identifies public HR and Talent Acquisition profiles, filters out confirmed former employees, and records source evidence.
7. **Agent 07 — Recruitment Email Research (`email_research.js`)**: Extracts publicly published hiring emails (`careers@`, `jobs@`, `talent@`, `hiring@`) while rejecting non-recruitment inboxes (`support@`, `info@`, `noreply@`, etc.).
8. **Agent 08 — Email Validation (`email_validation.js`)**: Separates syntax checks, domain/MX record checks (via Google DNS-over-HTTPS `dns.google/resolve`), official publication status, and unknown deliverability—never guessing email patterns or sending test emails.
9. **Agent 09 — Job Market Research (`job_research.js`)**: Checks public ATS APIs (Greenhouse, Lever) and career pages for fresher/intern/0–2 year roles.
10. **Agent 10 — Duplicate Detection (`deduplication.js`)**: Normalizes company names, strips legal suffixes (`Pvt Ltd`, `Inc`, etc.), canonicalizes domains and LinkedIn slugs, and preserves distinct subsidiaries (e.g., Zomato vs. Blinkit).
11. **Agent 11 — Quality Control (`quality_control.js`)**: Validates AI JSON outputs against strict schemas, requires evidence URLs, blocks unsafe/internal URLs (SSRF), strips untrusted HTML scripts (prompt-injection defense), and neutralizes spreadsheet formula injection.
12. **Agent 12 — Google Sheets Writer (`sheets_writer.js`)**: The sole module allowed to edit the spreadsheet—maps columns dynamically by header name, writes clickable `RichTextValue` links and cell notes, and performs read-back verification after every write.

### C. Supporting Infrastructure & Documentation
- **Infrastructure Modules**: `config.js`, `logger.js` (automatic API key redaction), `quota_manager.js` (per-provider rate/quota tracking & exponential backoff), `queue_manager.js` (Drive-backed persistent task queue & dead-letter storage), `net_client.js`, `backup.js`, and `scheduler.js`.
- **Directives (`directives/`)**: 6 markdown rulebooks separating policy from code (`discovery.md`, `company_verification.md`, `recruiter_research.md`, `email_validation.md`, `spreadsheet_update.md`, `quota_management.md`).
- **Documentation (`docs/`)**: `setup.md`, `deployment.md`, `user_guide.md`, and `troubleshooting.md`.
- **Automated Test Suite (`tests/`)**: 6 test files covering validation, deduplication, email rules, header mapping, quota/redaction, and end-to-end QA/queue behavior.

---

## 3. Technologies, Languages, APIs & Tools Used

- **Programming Languages**: JavaScript (Google Apps Script V8 runtime + Node.js compatible), Python 3.14 (used for initial offline `.xlsx` spreadsheet inspection & migration analysis), JSON, Markdown.
- **Cloud Platform**: Google Apps Script (`1dpBM9nCapqnzvvLFG962WPTixwHW9sUH16fEwx52AUxKSHS7SNp93m-W`), Google Sheets API v4, Google Drive (`DriveApp`), Google Apps Script `PropertiesService`, `LockService`, `ScriptApp` time-driven triggers (`Asia/Kolkata`).
- **External APIs**:
  - **Tavily Search API** (authorized web search, free tier: 1,000 credits/month, capped at 900 in code).
  - **Google Gemini API** (`gemini-flash-lite-latest` endpoint for structured JSON extraction).
  - **Google DNS-over-HTTPS (`dns.google/resolve`)** for MX record verification.
  - **Public ATS & Directory APIs** (Greenhouse, Lever, Ashby, SmartRecruiters, YC OSS India JSON).
- **Engineering & DevOps Tools**: `@google/clasp` (Apps Script CLI deployment), Node.js `v24.15.0` (`node --test` built-in test runner), `gdrive` CLI (initial read-only spreadsheet export), Git, Chrome DevTools browser automation for Apps Script setup and verification.

---

## 4. Verification & Observed Results

1. **Automated Unit & Integration Tests (`npm test`)**: **13/13 tests passed** with 0 failures.
2. **Live Migration (`migrateSpreadsheetSchema`)**: Backed up all 8 sheets (`backup_2026-12-17T08-02-52-893Z.json`) and migrated **217 companies** into `Companies` (`A–N`) with frozen Row 1 and active filters.
3. **Live Pilot Execution (`triggerDiscoveryBatch`)**: Discovered 5 candidates (`Hyderabad` / `SaaS`), enqueued 5, processed 3, rejected 2, deferred 2 on HTTP 429 cooldown, and appended & read-back verified row **219**.
4. **Cloud Triggers (`installTriggers`)**: Verified 2 active time-driven triggers in Apps Script (`/triggers`):
   - `triggerDiscoveryBatch` (every 6 hours)
   - `triggerWeeklyBackup` (weekly)

---

## 5. Known Limitation & Next Recommended Step

- **Gemini API Key (`AQ.Ab8RN6...`)**: During live testing, the provided `AQ.Ab8RN6...` key returned HTTP `404` on `generativelanguage.googleapis.com` (and `403` on Vertex AI). The system handled this gracefully via its deterministic Tavily fallback, which can occasionally use raw webpage titles as company names.
- **Recommended Action**: Generate a free standard Google AI Studio key (`AIza...`) at https://aistudio.google.com/apikey and update `GEMINI_API_KEY` in **Apps Script → Project Settings → Script Properties**. Once updated, all AI-assisted company, recruiter, and structured JSON extraction will run at full accuracy.
