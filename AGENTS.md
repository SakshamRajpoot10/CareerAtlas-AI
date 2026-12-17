# AGENTS.md — Multi-Agent Orchestration Specification

This repository implements a 12-agent deterministic + AI-assisted recruitment intelligence system on Google Apps Script.

| Agent ID | Module | Responsibility |
|---|---|---|
| Agent 01 | `src/orchestrator.js` | Master deterministic orchestrator, locks, time-limit guard, batching, checkpoints |
| Agent 02 | `src/discovery.js` | Rotating company discovery across India hubs, industries, and public sources |
| Agent 03 | `src/company_verification.js` | Entity existence, website ownership, India office presence verification |
| Agent 04 | `src/career_research.js` | Official website & career portal / ATS board discovery & validation |
| Agent 05 | `src/linkedin_research.js` | Official company LinkedIn page discovery via authorized search & website links |
| Agent 06 | `src/recruiter_research.js` | Public HR / Talent Acquisition profile discovery & current employer verification |
| Agent 07 | `src/email_research.js` | Publicly published recruitment & individual HR email extraction |
| Agent 08 | `src/email_validation.js` | Multi-level email validation (syntax, DNS/MX, publication, deliverability tiers) |
| Agent 09 | `src/job_research.js` | Entry-level (0–2 yrs / fresher / intern) role detection on career portals & ATS |
| Agent 10 | `src/deduplication.js` | Company, domain, LinkedIn, subsidiary-aware & contact deduplication |
| Agent 11 | `src/quality_control.js` | Strict QA gate, schema validation, source credibility tiers, injection defense |
| Agent 12 | `src/sheets_writer.js` | Sole Google Sheets writer, header-based mapping, hyperlinks, notes, read-back |
