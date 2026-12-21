/**
 * Configurable Asia/Kolkata scheduler, Apps Script global entrypoints, and Sheets UI menu.
 */
function onOpen() {
  if (typeof SpreadsheetApp === 'undefined') return;
  SpreadsheetApp.getUi()
    .createMenu('Recruitment Intelligence')
    .addItem('Run Discovery Batch Now (Ignore Night Window)', 'triggerDiscoveryBatchNow')
    .addItem('Fix Missing Serial Numbers (Col A)', 'fixMissingSerialNumbers')
    .addItem('Create Full Drive Backup Now', 'triggerManualBackup')
    .addItem('Install Automated Triggers', 'installTriggers')
    .addItem('Pause Automation', 'pauseAutomation')
    .addItem('Resume Automation', 'resumeAutomation')
    .addToUi();
}

function isWithinNightWindow() {
  var enabled = String(Config.getProp('NIGHT_WINDOW_ONLY', Config.DEFAULTS.NIGHT_WINDOW_ONLY)).toLowerCase() === 'true';
  if (!enabled) return true;
  // Asia/Kolkata is UTC+05:30 with no DST
  var istNow = new Date(Date.now() + 330 * 60 * 1000);
  var hour = istNow.getUTCHours();
  var startH = Config.getIntProp('WINDOW_START_HOUR', Config.DEFAULTS.WINDOW_START_HOUR);
  var endH = Config.getIntProp('WINDOW_END_HOUR', Config.DEFAULTS.WINDOW_END_HOUR);
  if (startH <= endH) {
    return hour >= startH && hour < endH;
  }
  return hour >= startH || hour < endH;
}

function triggerDiscoveryBatch() {
  if (!isWithinNightWindow()) {
    LoggerUtil.info('Scheduler', 'Outside nightly update window (12:00 AM - 6:00 AM IST); skipping');
    return { ok: true, skipped: true, reason: 'OUTSIDE_NIGHT_WINDOW' };
  }
  return Orchestrator.runDiscoveryAndResearchCycle();
}

function triggerDiscoveryBatchNow() {
  return Orchestrator.runDiscoveryAndResearchCycle();
}

function fixMissingSerialNumbers() {
  return SheetsWriter.fixMissingSerialNumbers();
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
