/**
 * Private Google Drive backup manager for the spreadsheet.
 */
var BackupManager = (function () {
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }
  function _log() { return typeof LoggerUtil !== 'undefined' ? LoggerUtil : require('./logger'); }
  function _queue() { return typeof QueueManager !== 'undefined' ? QueueManager : require('./queue_manager'); }

  function createFullBackup(reason) {
    if (typeof SpreadsheetApp === 'undefined') {
      return { ok: false, reason: 'SpreadsheetApp unavailable outside Apps Script' };
    }
    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheets = ss.getSheets();
    var snapshot = {
      spreadsheet_id: _cfg().SPREADSHEET_ID,
      spreadsheet_name: ss.getName(),
      backed_up_at: new Date().toISOString(),
      reason: reason || 'scheduled_backup',
      sheets: []
    };

    for (var s = 0; s < sheets.length; s++) {
      var sh = sheets[s];
      var lastRow = sh.getLastRow();
      var lastCol = sh.getLastColumn();
      var sheetData = {
        name: sh.getName(),
        hidden: sh.isSheetHidden(),
        lastRow: lastRow,
        lastCol: lastCol,
        rows: []
      };
      if (lastRow > 0 && lastCol > 0) {
        var range = sh.getRange(1, 1, lastRow, lastCol);
        var values = range.getValues();
        var notes = range.getNotes();
        var richTexts = range.getRichTextValues();
        for (var r = 0; r < lastRow; r++) {
          var rowObj = [];
          for (var c = 0; c < lastCol; c++) {
            var rt = richTexts[r][c];
            var link = rt ? rt.getLinkUrl() : null;
            rowObj.push({
              v: values[r][c],
              url: link || null,
              note: notes[r][c] || null
            });
          }
          sheetData.rows.push(rowObj);
        }
      }
      snapshot.sheets.push(sheetData);
    }

    var ts = new Date().toISOString().replace(/[:.]/g, '-');
    var filename = 'backup_' + ts + '.json';
    var ok = _queue().writeDriveJson(filename, snapshot);
    _log().info('BackupManager', 'Created spreadsheet backup: ' + filename, { ok: ok, sheetCount: sheets.length });
    return { ok: ok, filename: filename, sheetCount: sheets.length };
  }

  return {
    createFullBackup: createFullBackup
  };
})();

if (typeof module !== 'undefined') {
  module.exports = BackupManager;
}
