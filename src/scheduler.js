/**
 * Configurable Asia/Kolkata scheduler, Apps Script global entrypoints, and Sheets UI menu.
 */
function onOpen() {
  if (typeof SpreadsheetApp === 'undefined') return;
  SpreadsheetApp.getUi()
    .createMenu('Recruitment Intelligence')
    .addItem('Run Discovery & Research Batch Now', 'triggerDiscoveryBatch')
    .addItem('Create Full Drive Backup Now', 'triggerManualBackup')
    .addItem('Install Automated Triggers', 'installTriggers')
    .addItem('Pause Automation', 'pauseAutomation')
    .addItem('Resume Automation', 'resumeAutomation')
    .addToUi();
}

function triggerDiscoveryBatch() {
  return Orchestrator.runDiscoveryAndResearchCycle();
}

function triggerManualBackup() {
  return BackupManager.createFullBackup('manual_backup');
}

function triggerWeeklyBackup() {
  return Orchestrator.runWithLock('WeeklyBackup', function () {
    return BackupManager.createFullBackup('weekly_scheduled_backup');
  });
}

function migrateSpreadsheetSchema() {
  return SheetsWriter.migrateLegacySheet(true);
}

function consolidateSheetToSevenColumns() {
  return SheetsWriter.consolidateToSevenColumns(true);
}

function restyleSpreadsheet() {
  return SheetsWriter.restyleExistingSheet();
}

function pauseAutomation() {
  Config.setProp('AUTOMATION_ENABLED', 'false');
  LoggerUtil.info('Scheduler', 'Automation paused by user');
  return { ok: true, enabled: false };
}

function resumeAutomation() {
  Config.setProp('AUTOMATION_ENABLED', 'true');
  LoggerUtil.info('Scheduler', 'Automation resumed by user');
  return { ok: true, enabled: true };
}

function removeAllTriggers() {
  if (typeof ScriptApp === 'undefined') return 0;
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    ScriptApp.deleteTrigger(triggers[i]);
  }
  return triggers.length;
}

function installTriggers() {
  if (typeof ScriptApp === 'undefined') return { ok: false, reason: 'ScriptApp unavailable' };
  removeAllTriggers();

  // Company discovery & research batch: every 10 minutes
  ScriptApp.newTrigger('triggerDiscoveryBatch')
    .timeBased()
    .everyMinutes(10)
    .create();

  // Weekly full backup: Sundays at 02:00 Asia/Kolkata
  ScriptApp.newTrigger('triggerWeeklyBackup')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(2)
    .create();

  LoggerUtil.info('Scheduler', 'Installed time-driven triggers (10m discovery, weekly backup)');
  return { ok: true, triggersInstalled: 2 };
}

if (typeof module !== 'undefined') {
  module.exports = {
    pauseAutomation: pauseAutomation,
    resumeAutomation: resumeAutomation
  };
}
