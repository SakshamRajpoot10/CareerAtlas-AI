# Troubleshooting

- **Quota Exhausted**: Check `QuotaManager.getUsageSummary()` in Apps Script logs. Discovery pauses AI steps automatically until the daily/monthly bucket resets.
- **Lock Contention**: If a previous run is still active, the next scheduled run exits cleanly.
- **Dead-Letter Tasks**: Inspect `Recruitment_Intelligence_Private_Data/research_queue.json` in Google Drive under `deadLetter`.
- **Restore from Backup**: Backups are stored as `backup_<timestamp>.json` in `Recruitment_Intelligence_Private_Data` in Google Drive.
