# Spreadsheet Update Directive (Agent 12)

- Maintain one visible worksheet (`Companies`) with frozen row 1, filter enabled, and columns:
  `Serial number` | `Company name` | `Official company website` | `Official career portal` | `Company LinkedIn profile` | `HR LinkedIn profile 1..7` | `Company recruitment emails` | `Individual HR professional emails`.
- Identify columns dynamically by header name; expand HR columns before email columns if >7 recruiters are found.
- Use clickable `RichTextValue` hyperlinks; recruiter names as labels; multi-line emails (`\n`); cell notes for source URLs, verification dates, and confidence.
- Use `"Not publicly available."` when researched and not found; `"Pending verification."` when not yet researched.
- Never overwrite verified values with empty/unverified values; never delete records automatically; always verify via read-back.
