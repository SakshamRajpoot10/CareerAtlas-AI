# Deployment Guide

1. Authenticate clasp: `npx @google/clasp login`
2. Attach to the spreadsheet: `npx @google/clasp create --type sheets --parentId 1V-QTd0kmORa6i-UGBTS8lKi2muDznZ_cp39K6YafcOI --rootDir src` (or copy `.clasp.json` with existing scriptId)
3. Push code: `npm run push`
4. In Apps Script editor:
   - Run `migrateSpreadsheetSchema` once (creates full Drive backup first, then migrates `Companies` to `A..N`).
   - Run `installTriggers` once to activate the 6-hour discovery & weekly backup triggers in `Asia/Kolkata`.
