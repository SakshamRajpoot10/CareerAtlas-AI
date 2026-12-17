# CareerAtlas AI

> **Autonomous 12-agent AI recruitment intelligence & company discovery engine for India tech hiring.**

**CareerAtlas AI** runs 24/7 in the cloud on **Google Apps Script** and **Google Sheets**—automatically discovering genuine technology companies across India (with a primary focus on **Bengaluru** startups, product companies, SaaS, AI/ML, GCCs, and MNCs), verifying their official websites, career portals, company LinkedIn pages, current HR/Talent Acquisition profiles, and publicly published recruitment emails, and keeping your job-search spreadsheet cleanly updated every **10 minutes**.

---

## Why CareerAtlas AI?

For freshers and early-career engineers (0–2 years experience, B.Tech CSE graduates, interns, GETs, SDE-1s), finding verified companies and reaching the right recruiters is time-consuming and messy. **CareerAtlas AI** solves this by:

- **Running 24/7 in the Cloud**: Deployed on Google Apps Script (`Asia/Kolkata` timezone)—your computer and browser can be completely turned off.
- **Updating Every 10 Minutes**: Automatically researches and adds new verified companies, keeping Bengaluru startups and major tech employers front and center.
- **Zero Clutter, One-Click Contacts**: Every company has its clickable website, career portal, company LinkedIn, a numbered clickable list of HR LinkedIn profiles in one cell, and verified recruitment emails.
- **Strict Quality & Anti-Duplicate Gates**: Never guesses emails, excludes former employees, blocks fake/parked domains, and prevents duplicate company entries.

> **Want to set this up on your own Google Sheet?**  
> Open **[SETUP_GUIDE.md](SETUP_GUIDE.md)** for complete step-by-step instructions—including a **ready-to-paste Antigravity AI prompt** for automated setup and a manual guide for deploying without AI.

---

## How It Works (12-Agent Architecture)

```mermaid
flowchart LR
    T["10-Min Cloud Trigger"] --> A1["Agent 01: Orchestrator"]
    A1 --> A2["Agent 02: Discovery (Bengaluru-First)"]
    A2 --> A3["Agent 03: Identity & India Check"]
    A3 --> A4["Agent 04: Career & ATS Portal"]
    A3 --> A5["Agent 05: Company LinkedIn"]
    A3 --> A6["Agent 06: HR / Recruiter Research"]
    A4 --> A7["Agent 07: Email Extraction"]
    A7 --> A8["Agent 08: Email Validation (MX/Syntax)"]
    A4 --> A9["Agent 09: Entry-Level Job Check"]
    A5 & A6 & A8 & A9 --> A10["Agent 10: Deduplication"]
    A10 --> A11["Agent 11: QA & Security Gate"]
    A11 --> A12["Agent 12: Sheets Writer (Read-Back)"]
```

---

## Spreadsheet Layout (`Companies`)

The live database uses a clean, boxed **7-column (`A–G`)** table with frozen `Serial number` & `Company name` columns, wrapped multi-line rows, and active filters:

| Col | Field | Description |
|---|---|---|
| **A** | `Serial number` | Sequential row number (frozen) |
| **B** | `Company name` | Verified official company name (frozen; evidence stored in cell note) |
| **C** | `Official company website` | Clickable company domain |
| **D** | `Official career portal` | Clickable official careers page or ATS board (Greenhouse, Lever, Ashby, Workday, SmartRecruiters) |
| **E** | `Company LinkedIn profile` | Clickable official LinkedIn company page |
| **F** | `HR LinkedIn profiles` | Numbered, individually clickable list of current HR / Talent Acquisition profiles |
| **G** | `Recruitment emails` | Publicly published company & recruitment emails (one per line) |

*Missing fields are left cleanly blank—no placeholder clutter.*

---

## Tech Stack & Tools

| Layer | Technologies |
|---|---|
| **Cloud Runtime** | Google Apps Script (V8), `PropertiesService`, `LockService`, `ScriptApp` triggers |
| **Database & Backup** | Google Sheets (`SpreadsheetApp` + Sheets API v4), Google Drive (`DriveApp` private JSON backups) |
| **AI & Search** | Google Gemini API (`gemini-flash-lite-latest` structured JSON), Tavily Search API |
| **Verification & ATS** | Google DNS-over-HTTPS (`dns.google/resolve`), Greenhouse/Lever/Ashby/SmartRecruiters APIs, YC OSS India API |
| **Testing & DevOps** | Node.js `v24.15.0` (`node --test`), `@google/clasp`, Git, Python 3.14 |

---

## Repository Structure

```text
├── appsscript.json            # Apps Script manifest & OAuth scopes (Asia/Kolkata)
├── package.json               # Node test runner & clasp deployment scripts
├── directives/                # Agent operating rules (discovery, verification, QA, quotas)
├── src/                       # 19 Google Apps Script modules + appsscript.json
├── tests/                     # 6 automated test suites (13 tests via `npm test`)
├── docs/                      # Setup, deployment, user guide, and troubleshooting
└── PROJECT_REPORT.md          # Detailed plain-English final project report
```

---

## Quick Start & Operations

```powershell
# 1. Run all automated unit & integration tests
npm test

# 2. Push source updates to Google Apps Script
npm run push
```

- **Pause / Resume / Manual Run**: Open the Google Sheet → **Recruitment Intelligence** menu → **Pause Automation**, **Resume Automation**, **Run Discovery & Research Batch Now**, or **Create Full Drive Backup Now**.
- **Guides**: [Setup](docs/setup.md) · [Deployment](docs/deployment.md) · [User Guide](docs/user_guide.md) · [Troubleshooting](docs/troubleshooting.md) · [Final Project Report](PROJECT_REPORT.md)
