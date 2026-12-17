# Implementation Plan & Architecture

1. **Phase 1 — Environment & Spreadsheet Audit**: Exported live spreadsheet `1V-QTd0kmORa6i-UGBTS8lKi2muDznZ_cp39K6YafcOI` (217 companies, 676 HR profile cells in `Companies`, 7 hidden auxiliary sheets).
2. **Phase 2 — Project Foundation**: Config, secret-redacting logger, quota manager, Drive-backed queue/evidence store, security controls.
3. **Phase 3 — Spreadsheet Integration & Migration**: Backup to private Drive JSON, migrate `Companies` from 20-col layout (row 5 header, col A spacer) to 14-col layout (`A..N`, row 1 frozen header, filter enabled, cell notes for evidence).
4. **Phase 4 & 5 — 12 Specialized Agents**: Deterministic HTTP/ATS/DNS/HTML extraction + Gemini free-tier structured JSON + Tavily authorized search + strict QA & deduplication.
5. **Phase 6–10 — Scheduling, Pilot, Deployment & Verification**: `Asia/Kolkata` time-driven triggers, live pilot preview, production deployment, read-back & trigger log verification.
