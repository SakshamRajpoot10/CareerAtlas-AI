# Quota Management Directive

- Track per-provider usage counters (`gemini`, `tavily`, `urlfetch`, `hunter`) in `PropertiesService`.
- Stop gracefully before exhausting free-tier RPM/RPD/monthly limits.
- Cache search & verification results to avoid duplicate requests.
- Apply exponential backoff on HTTP 429 / 5xx; never auto-enable billing.
- If AI quota is exhausted, continue deterministic checks or pause AI tasks until quota resets.
