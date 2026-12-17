# Email Validation Directive (Agent 08)

- Separate validation levels: `SYNTAX_VALID`, `DOMAIN_EXISTS`, `MX_RECORD_AVAILABLE`, `OFFICIALLY_PUBLISHED`, `PUBLIC_PROFESSIONAL_WITH_SOURCE`, `INDEPENDENTLY_VERIFIED`, `UNKNOWN_DELIVERABILITY`, `HISTORICAL_OUTDATED`, `INVALID`.
- Domain/MX validation never proves an individual mailbox exists. Catch-all domains must not be marked confirmed.
- Reject support, grievance, investor, privacy, and no-reply inboxes. Never guess email patterns. Never send test emails without explicit approval.
