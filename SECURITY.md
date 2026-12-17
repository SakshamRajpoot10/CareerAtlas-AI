# Security & Privacy Policy

1. **Secrets Management**: API keys (`GEMINI_API_KEY`, `TAVILY_API_KEY`, optional `HUNTER_API_KEY`) are stored exclusively in Google Apps Script `PropertiesService.getScriptProperties()`. Never commit keys to Git or write them to spreadsheet cells or logs.
2. **Log Redaction**: `src/logger.js` automatically redacts API keys, bearer tokens, and `key=` query parameters.
3. **Least-Privilege OAuth Scopes**: `appsscript.json` requests only `spreadsheets`, `drive.file`, `script.external_request`, and `script.scriptapp`.
4. **Prompt Injection Defense**: All fetched webpage HTML/text is stripped of scripts/styles, truncated, and wrapped as untrusted data; AI outputs are strictly validated against JSON schema and evidence URLs.
5. **SSRF & URL Validation**: External URLs must be `http:` or `https:`, non-localhost, non-private IPv4/IPv6 ranges, with bounded response size and timeouts.
6. **Formula Injection Prevention**: Cell text starting with `=`, `+`, `-`, `@`, `\t`, or `\r` is neutralized before writing to Google Sheets.
7. **Compliance**: No LinkedIn login/CAPTCHA bypass, no private personal email/phone harvesting, no automated cold emailing or job applications.
