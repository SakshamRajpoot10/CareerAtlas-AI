/**
 * Agent 12 — Google Sheets Writer, Schema Mapper, Consolidation Engine, and Read-Back Verifier.
 * Sole module permitted to modify the live Google Spreadsheet.
 */
var SheetsWriter = (function () {
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }
  function _log() { return typeof LoggerUtil !== 'undefined' ? LoggerUtil : require('./logger'); }
  function _qc() { return typeof QualityControl !== 'undefined' ? QualityControl : require('./quality_control'); }
  function _dedup() { return typeof Deduplication !== 'undefined' ? Deduplication : require('./deduplication'); }

  function buildHeaderMap(headers) {
    var map = {};
    for (var i = 0; i < headers.length; i++) {
      var h = String(headers[i] || '').trim();
      if (h) map[h] = i;
    }
    return map;
  }

  function formatWebsiteLabel(url) {
    if (!url) return '';
    return _dedup().canonicalDomain(url) || url;
  }

  function applyTableTheme(sheet, totalDataRows) {
    var totalRows = totalDataRows + 1;
    var headerRange = sheet.getRange(1, 1, 1, 7);
    headerRange
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#ffffff')
      .setVerticalAlignment('middle')
      .setHorizontalAlignment('left');
    sheet.setRowHeight(1, 36);

    sheet.setFrozenRows(1);
    sheet.setFrozenColumns(2); // Keep Serial number (A) & Company name (B) static

    if (totalDataRows > 0) {
      var dataRange = sheet.getRange(2, 1, totalDataRows, 7);
      dataRange
        .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
        .setVerticalAlignment('top')
        .setFontColor('#0f172a');

      // Subtle alternating row shading for clear company separation
      var vals = dataRange.getValues();
      var bgs = [];
      for (var r = 0; r < totalDataRows; r++) {
        var bg = (r % 2 === 0) ? '#ffffff' : '#f8fafc';
        bgs.push([bg, bg, bg, bg, bg, bg, bg]);
        var hrLines = String(vals[r][5] || '').split('\n').length;
        var emLines = String(vals[r][6] || '').split('\n').length;
        var maxLines = Math.max(1, hrLines, emLines);
        sheet.setRowHeight(r + 2, Math.max(28, maxLines * 20 + 8));
      }
      dataRange.setBackgrounds(bgs);
    }

    // Proper boxing / borders around every row and column
    var fullRange = sheet.getRange(1, 1, totalRows, 7);
    fullRange.setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);

    sheet.setColumnWidth(1, 70);
    sheet.setColumnWidth(2, 220);
    sheet.setColumnWidth(3, 190);
    sheet.setColumnWidth(4, 150);
    sheet.setColumnWidth(5, 190);
    sheet.setColumnWidth(6, 280);
    sheet.setColumnWidth(7, 270);
  }

  function restyleExistingSheet() {
    if (typeof SpreadsheetApp === 'undefined') return { ok: false };
    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheet = ss.getSheetByName(_cfg().PRIMARY_SHEET_NAME);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return { ok: true, rows: 0 };

    // Re-index Column A (Serial number) sequentially for all non-empty company rows
    var vals = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    var lastNonEmptyRow = 1;
    var serialUpdates = [];
    var count = 0;
    for (var i = 0; i < vals.length; i++) {
      var comp = String(vals[i][1] || '').trim();
      if (comp) {
        count++;
        serialUpdates.push([count]);
        lastNonEmptyRow = i + 2;
      } else {
        serialUpdates.push(['']);
      }
    }
    if (serialUpdates.length > 0) {
      sheet.getRange(2, 1, serialUpdates.length, 1).setValues(serialUpdates);
    }

    var dataRows = Math.max(0, lastNonEmptyRow - 1);
    applyTableTheme(sheet, dataRows);
    _log().info('SheetsWriter', 'Applied boxed table theme and re-indexed Serial numbers', { rows: dataRows });
    return { ok: true, rows: dataRows };
  }

  function isPlaceholderStatus(val) {
    if (!val) return true;
    var low = String(val).trim().toLowerCase();
    return low === 'not publicly available.' ||
      low === 'not publicly available' ||
      low === 'pending verification.' ||
      low === 'pending verification' ||
      low === 'not published' ||
      low === 'not verified' ||
      low === 'not found' ||
      low === 'n/a';
  }

  function makeRichLink(label, url) {
    var cleanLabel = isPlaceholderStatus(label) && !url ? '' : String(label || '').trim();
    if (typeof SpreadsheetApp === 'undefined') {
      return { text: cleanLabel, url: url || null };
    }
    var safeLabel = _qc().sanitizeSpreadsheetCell(cleanLabel);
    var builder = SpreadsheetApp.newRichTextValue().setText(safeLabel);
    if (url && _qc().isSafeExternalUrl(url) && safeLabel.length > 0) {
      builder.setLinkUrl(url);
    }
    return builder.build();
  }

  /**
   * Builds a numbered multi-line RichTextValue where each recruiter name is individually clickable.
   */
  function makeMultiLinkCell(items) {
    var validItems = (items || []).filter(function (it) {
      return it && it.name && !isPlaceholderStatus(it.name);
    });
    if (validItems.length === 0) {
      return makeRichLink('', null);
    }

    var lines = [];
    var ranges = [];
    var offset = 0;
    for (var i = 0; i < validItems.length; i++) {
      var prefix = (i + 1) + '. ';
      var nameText = _qc().sanitizeSpreadsheetCell(String(validItems[i].name).trim());
      var line = prefix + nameText;
      var start = offset + prefix.length;
      var end = start + nameText.length;
      if (validItems[i].url && _qc().isSafeExternalUrl(validItems[i].url)) {
        ranges.push({ start: start, end: end, url: validItems[i].url });
      }
      lines.push(line);
      offset += line.length + 1; // +1 for '\n'
    }

    var fullText = lines.join('\n');
    if (typeof SpreadsheetApp === 'undefined') {
      return { text: fullText, links: ranges };
    }
    var builder = SpreadsheetApp.newRichTextValue().setText(fullText);
    for (var j = 0; j < ranges.length; j++) {
      builder.setLinkUrl(ranges[j].start, ranges[j].end, ranges[j].url);
    }
    return builder.build();
  }

  function readExistingCompanies() {
    if (typeof SpreadsheetApp === 'undefined') return [];
    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheet = ss.getSheetByName(_cfg().PRIMARY_SHEET_NAME);
    if (!sheet) throw new Error('Primary worksheet not found: ' + _cfg().PRIMARY_SHEET_NAME);

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 2) return [];

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var hMap = buildHeaderMap(headers);
    var compCol = hMap['Company name'];
    var webCol = hMap['Official company website'];
    var carCol = hMap['Official career portal'];
    var liCol = hMap['Company LinkedIn profile'];

    if (compCol === undefined) {
      throw new Error('Sheet missing "Company name" header in row 1.');
    }

    // Find last non-empty company row first to avoid loading RichTextValues for blank serial-only rows
    var compColVals = sheet.getRange(2, compCol + 1, lastRow - 1, 1).getValues();
    var lastDataOffset = -1;
    for (var idx = compColVals.length - 1; idx >= 0; idx--) {
      if (String(compColVals[idx][0] || '').trim()) {
        lastDataOffset = idx;
        break;
      }
    }
    if (lastDataOffset < 0) return [];

    var rowCount = lastDataOffset + 1;
    var values = sheet.getRange(2, 1, rowCount, lastCol).getValues();
    var richTexts = sheet.getRange(2, 1, rowCount, lastCol).getRichTextValues();
    var records = [];

    for (var r = 0; r < values.length; r++) {
      var name = String(values[r][compCol] || '').trim();
      if (!name) continue;
      var webRt = webCol !== undefined ? richTexts[r][webCol] : null;
      var carRt = carCol !== undefined ? richTexts[r][carCol] : null;
      var liRt = liCol !== undefined ? richTexts[r][liCol] : null;
      records.push({
        rowNumber: r + 2,
        company_name: name,
        official_website: (webRt && webRt.getLinkUrl()) || String(values[r][webCol] || ''),
        career_portal: (carRt && carRt.getLinkUrl()) || String(values[r][carCol] || ''),
        company_linkedin: (liRt && liRt.getLinkUrl()) || String(values[r][liCol] || '')
      });
    }
    return records;
  }

  /**
   * Consolidates the 14-column sheet into the clean 7-column A-G layout:
   * - Leaves missing values blank ("")
   * - Merges HR profiles into one numbered clickable list column (F)
   * - Merges recruitment emails into one column (G) and removes Individual HR emails column
   */
  function consolidateToSevenColumns(backupFirst) {
    if (typeof SpreadsheetApp === 'undefined') {
      return { ok: false, reason: 'SpreadsheetApp unavailable' };
    }
    if (backupFirst && typeof BackupManager !== 'undefined') {
      var bRes = BackupManager.createFullBackup('pre_7col_consolidation_backup');
      if (!bRes.ok) throw new Error('Backup failed before consolidation; aborting.');
    }

    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheet = ss.getSheetByName(_cfg().PRIMARY_SHEET_NAME);
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2) return { ok: true, rows: 0 };

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var hMap = buildHeaderMap(headers);
    var vals = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    var rts = sheet.getRange(2, 1, lastRow - 1, lastCol).getRichTextValues();
    var notes = sheet.getRange(2, 1, lastRow - 1, lastCol).getNotes();

    var outRts = [];
    var outNotes = [];

    for (var i = 0; i < vals.length; i++) {
      var compIdx = hMap['Company name'] !== undefined ? hMap['Company name'] : 1;
      var compName = String(vals[i][compIdx] || '').trim();
      if (!compName) continue;
      // Remove accidental generic test rows from earlier fallback test
      if (compName === 'Senior Software Engineer' || compName === 'Jobs') continue;

      var serial = outRts.length + 1;
      var rowRts = new Array(7);
      var rowNotes = ['', '', '', '', '', '', ''];

      rowRts[0] = makeRichLink(String(serial), null);
      rowRts[1] = makeRichLink(compName, null);
      rowNotes[1] = notes[i][compIdx] || '';

      var webIdx = hMap['Official company website'] !== undefined ? hMap['Official company website'] : 2;
      var webUrl = rts[i][webIdx] ? rts[i][webIdx].getLinkUrl() : null;
      var webVal = String(vals[i][webIdx] || '').trim();
      rowRts[2] = webUrl ? makeRichLink(isPlaceholderStatus(webVal) ? formatWebsiteLabel(webUrl) : webVal, webUrl)
        : makeRichLink('', null);
      rowNotes[2] = notes[i][webIdx] || '';

      var carIdx = hMap['Official career portal'] !== undefined ? hMap['Official career portal'] : 3;
      var carUrl = rts[i][carIdx] ? rts[i][carIdx].getLinkUrl() : null;
      var carVal = String(vals[i][carIdx] || '').trim();
      rowRts[3] = carUrl ? makeRichLink(isPlaceholderStatus(carVal) ? 'Open careers' : carVal, carUrl)
        : makeRichLink('', null);
      rowNotes[3] = notes[i][carIdx] || '';

      var liIdx = hMap['Company LinkedIn profile'] !== undefined ? hMap['Company LinkedIn profile'] : 4;
      var liUrl = rts[i][liIdx] ? rts[i][liIdx].getLinkUrl() : null;
      var liVal = String(vals[i][liIdx] || '').trim();
      rowRts[4] = liUrl ? makeRichLink(isPlaceholderStatus(liVal) ? compName : liVal, liUrl)
        : makeRichLink('', null);
      rowNotes[4] = notes[i][liIdx] || '';

      // Collect HR LinkedIn profiles (either already consolidated or from HR LinkedIn profile 1..N)
      var hrItems = [];
      var hrNotes = [];
      if (hMap['HR LinkedIn profiles'] !== undefined) {
        var existingHrRt = rts[i][hMap['HR LinkedIn profiles']];
        if (existingHrRt) {
          var runs = existingHrRt.getRuns();
          for (var rIdx = 0; rIdx < runs.length; rIdx++) {
            var runUrl = runs[rIdx].getLinkUrl();
            var runText = runs[rIdx].getText().replace(/^\d+\.\s*/, '').trim();
            if (runUrl && runText) hrItems.push({ name: runText, url: runUrl });
          }
        }
        if (notes[i][hMap['HR LinkedIn profiles']]) hrNotes.push(notes[i][hMap['HR LinkedIn profiles']]);
      } else {
        for (var c = 0; c < headers.length; c++) {
          if (/^HR LinkedIn profile \d+$/i.test(String(headers[c] || '').trim())) {
            var hVal = String(vals[i][c] || '').trim();
            var hUrl = rts[i][c] ? rts[i][c].getLinkUrl() : null;
            if (hUrl && !isPlaceholderStatus(hVal)) {
              hrItems.push({ name: hVal, url: hUrl });
            }
            if (notes[i][c] && !/not independently reverified/i.test(notes[i][c])) {
              hrNotes.push(notes[i][c]);
            }
          }
        }
      }
      rowRts[5] = makeMultiLinkCell(hrItems);
      rowNotes[5] = hrNotes.join('\n');

      // Collect Recruitment emails (merge Company recruitment emails + Individual HR professional emails)
      var rawEmails = [];
      var emailColNames = ['Recruitment emails', 'Company recruitment emails', 'Individual HR professional emails'];
      for (var ec = 0; ec < emailColNames.length; ec++) {
        var eIdx = hMap[emailColNames[ec]];
        if (eIdx !== undefined) {
          var cellText = String(vals[i][eIdx] || '').trim();
          if (!isPlaceholderStatus(cellText)) {
            var parts = cellText.split(/\r?\n/);
            for (var p = 0; p < parts.length; p++) {
              var line = parts[p].trim();
              if (line && !isPlaceholderStatus(line)) rawEmails.push(line);
            }
          }
        }
      }
      var uniqueEmails = _dedup().deduplicateEmails(rawEmails);
      rowRts[6] = makeRichLink(uniqueEmails.join('\n'), null);

      outRts.push(rowRts);
      outNotes.push(rowNotes);
    }

    if (sheet.getFilter()) sheet.getFilter().remove();
    sheet.clear();
    if (sheet.getMaxColumns() > 7) {
      sheet.deleteColumns(8, sheet.getMaxColumns() - 7);
    }

    sheet.getRange(1, 1, 1, 7).setValues([_cfg().REQUIRED_HEADERS]);
    sheet.getRange(1, 1, 1, 7).setFontWeight('bold').setBackground('#1a73e8').setFontColor('#ffffff');
    sheet.setFrozenRows(1);

    if (outRts.length > 0) {
      var targetRange = sheet.getRange(2, 1, outRts.length, 7);
      targetRange.setRichTextValues(outRts);
      targetRange.setNotes(outNotes);
      targetRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
      targetRange.setVerticalAlignment('top');
    }

    sheet.setColumnWidth(1, 70);
    sheet.setColumnWidth(2, 220);
    sheet.setColumnWidth(3, 180);
    sheet.setColumnWidth(4, 150);
    sheet.setColumnWidth(5, 180);
    sheet.setColumnWidth(6, 260);
    sheet.setColumnWidth(7, 250);

    sheet.getRange(1, 1, outRts.length + 1, 7).createFilter();
    _log().info('SheetsWriter', 'Consolidated to 7-column layout', { totalCompanies: outRts.length });
    return { ok: true, consolidatedCount: outRts.length };
  }

  function appendVerifiedCompany(record) {
    if (typeof SpreadsheetApp === 'undefined') {
      return { ok: false, reason: 'SpreadsheetApp unavailable' };
    }
    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheet = ss.getSheetByName(_cfg().PRIMARY_SHEET_NAME);
    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var hMap = buildHeaderMap(headers);

    var lastRow = sheet.getLastRow();
    var nextRow = 2;
    var serial = 1;
    var serialColIdx = hMap['Serial number'] !== undefined ? hMap['Serial number'] : 0;
    var compColIdx = hMap['Company name'] !== undefined ? hMap['Company name'] : 1;

    if (lastRow >= 2) {
      var readWidth = Math.max(serialColIdx, compColIdx) + 1;
      var abVals = sheet.getRange(2, 1, lastRow - 1, readWidth).getValues();
      var lastDataRow = 1;
      var lastSerialNum = 0;
      var missingSerialUpdates = [];
      for (var idx = 0; idx < abVals.length; idx++) {
        var rowNum = idx + 2;
        var compVal = String(abVals[idx][compColIdx] || '').trim();
        var existingSerialRaw = abVals[idx][serialColIdx];
        var existingSerialNum = parseInt(existingSerialRaw, 10);

        if (compVal) {
          lastDataRow = rowNum;
          if (!isNaN(existingSerialNum) && existingSerialNum > 0) {
            lastSerialNum = existingSerialNum;
          } else {
            // Backfill missing serial number sequentially from previous number
            lastSerialNum = lastSerialNum + 1;
            missingSerialUpdates.push({ row: rowNum, serial: lastSerialNum });
          }
        }
      }
      // Write back any missing serial numbers on existing company rows
      for (var ms = 0; ms < missingSerialUpdates.length; ms++) {
        sheet.getRange(missingSerialUpdates[ms].row, serialColIdx + 1).setValue(missingSerialUpdates[ms].serial);
      }
      nextRow = lastDataRow + 1;

      // Preserve existing pre-filled serial number on nextRow if valid, otherwise continue sequentially
      var nextExistingRaw = nextRow <= lastRow ? sheet.getRange(nextRow, serialColIdx + 1).getValue() : '';
      var nextExistingNum = parseInt(nextExistingRaw, 10);
      if (!isNaN(nextExistingNum) && nextExistingNum > lastSerialNum) {
        serial = nextExistingNum;
      } else {
        serial = lastSerialNum + 1;
      }
    }
    var recruiters = record.recruiters || [];

    var rowRts = new Array(lastCol);
    var rowNotes = new Array(lastCol);
    for (var c = 0; c < lastCol; c++) {
      rowRts[c] = makeRichLink('', null);
      rowNotes[c] = '';
    }

    var evidenceNote = 'Verified: ' + (record.verified_at || new Date().toISOString()) +
      '\nSources: ' + (record.source_urls || []).slice(0, 5).join(', ');

    // CRITICAL FIX: Live sheet Column A header may be blank, so fall back to index 0 instead of undefined!
    rowRts[serialColIdx] = makeRichLink(String(serial), null);
    rowRts[compColIdx] = makeRichLink(record.company_name, null);
    rowNotes[compColIdx] = evidenceNote;

    if (record.official_website) {
      rowRts[hMap['Official company website']] = makeRichLink(formatWebsiteLabel(record.official_website), record.official_website);
    }
    if (record.career_portal) {
      rowRts[hMap['Official career portal']] = makeRichLink('Open careers', record.career_portal);
    }
    if (record.company_linkedin) {
      rowRts[hMap['Company LinkedIn profile']] = makeRichLink(record.company_name, record.company_linkedin);
    }

    var hrCol = hMap['HR LinkedIn profiles'];
    if (hrCol !== undefined) {
      var hrItems = recruiters.map(function (r) { return { name: r.name, url: r.linkedin_url }; });
      rowRts[hrCol] = makeMultiLinkCell(hrItems);
      if (recruiters.length > 0) {
        rowNotes[hrCol] = recruiters.map(function (r) {
          return r.name + ' (' + (r.designation || 'HR') + ') - ' + (r.source_urls || []).join(', ');
        }).join('\n');
      }
    }

    var dedupedEmailCount = 0;
    var emailCol = hMap['Recruitment emails'];
    if (emailCol !== undefined) {
      var allEmails = [].concat(record.company_recruitment_emails || []);
      for (var j = 0; j < recruiters.length; j++) {
        if (recruiters[j].professional_email) {
          allEmails.push(recruiters[j].name + ': ' + recruiters[j].professional_email);
        }
      }
      var deduped = _dedup().deduplicateEmails(allEmails);
      dedupedEmailCount = deduped.length;
      rowRts[emailCol] = makeRichLink(deduped.join('\n'), null);
    }

    var writeRange = sheet.getRange(nextRow, 1, 1, lastCol);
    writeRange.setRichTextValues([rowRts]);
    writeRange.setNotes([rowNotes]);
    writeRange.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
    writeRange.setVerticalAlignment('top');
    var bg = ((nextRow - 2) % 2 === 0) ? '#ffffff' : '#f8fafc';
    writeRange.setBackground(bg);
    writeRange.setBorder(true, true, true, true, true, true, '#cbd5e1', SpreadsheetApp.BorderStyle.SOLID);
    // Dynamically size row height based on HR LinkedIn profiles, emails, and wrapped company name length
    var nameLines = Math.max(1, Math.ceil(String(record.company_name || '').length / 26));
    var hrLines = Math.max(1, recruiters.length);
    var emailLines = Math.max(1, dedupedEmailCount || (record.company_recruitment_emails || []).length);
    var maxLines = Math.max(nameLines, hrLines, emailLines);
    sheet.setRowHeight(nextRow, Math.max(30, maxLines * 22 + 10));
    sheet.getRange(nextRow, serialColIdx + 1).setHorizontalAlignment('center').setVerticalAlignment('middle');

    var readBackName = String(sheet.getRange(nextRow, hMap['Company name'] + 1).getValue() || '').trim();
    if (readBackName !== _qc().sanitizeSpreadsheetCell(record.company_name)) {
      throw new Error('Read-back verification failed at row ' + nextRow);
    }

    _log().info('SheetsWriter', 'Appended & verified company', { row: nextRow, serial: serial, company: record.company_name });
    return { ok: true, row: nextRow, serial: serial, company: record.company_name };
  }

  /**
   * Scans Column A & B on the Companies tab and fills any missing serial numbers
   * sequentially from the previous row's number (never overwrites existing valid numbers).
   */
  function fixMissingSerialNumbers() {
    if (typeof SpreadsheetApp === 'undefined') return { ok: false, reason: 'SpreadsheetApp unavailable' };
    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheet = ss.getSheetByName(_cfg().PRIMARY_SHEET_NAME);
    if (!sheet) return { ok: false, reason: 'Companies sheet not found' };
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return { ok: true, fixed: 0 };

    var abVals = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    var lastSerialNum = 0;
    var fixed = 0;
    for (var i = 0; i < abVals.length; i++) {
      var rowNum = i + 2;
      var compVal = String(abVals[i][1] || '').trim();
      var existingNum = parseInt(abVals[i][0], 10);
      if (!compVal) continue;
      if (!isNaN(existingNum) && existingNum > lastSerialNum) {
        lastSerialNum = existingNum;
      } else {
        lastSerialNum = lastSerialNum + 1;
        var cell = sheet.getRange(rowNum, 1);
        cell.setValue(lastSerialNum).setHorizontalAlignment('center').setVerticalAlignment('middle');
        fixed++;
      }
    }
    _log().info('SheetsWriter', 'Fixed missing serial numbers in Column A', { fixed: fixed, lastSerial: lastSerialNum });
    return { ok: true, fixed: fixed, lastSerial: lastSerialNum };
  }

  /**
   * Appends newly discovered HR profiles to the "HR profiles" tab (3-row header block).
   * Row 3 Headers: ["x", "No.", "Company", "LinkedIn profile", "Role or hiring scope", "Evidence", "Profile URL"]
   */
  function appendHrProfiles(serial, companyName, recruiters) {
    if (typeof SpreadsheetApp === 'undefined' || !recruiters || recruiters.length === 0) return { ok: true, added: 0 };
    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheet = ss.getSheetByName('HR profiles');
    if (!sheet) return { ok: false, reason: 'HR profiles tab not found' };

    var lastRow = sheet.getLastRow();
    var existingUrls = {};
    if (lastRow >= 4) {
      var urlVals = sheet.getRange(4, 7, lastRow - 3, 1).getValues();
      for (var i = 0; i < urlVals.length; i++) {
        var u = _dedup().normalizeLinkedInUrl(String(urlVals[i][0] || ''));
        if (u) existingUrls[u] = true;
      }
    }

    var toWrite = [];
    for (var j = 0; j < recruiters.length; j++) {
      var r = recruiters[j];
      var normUrl = _dedup().normalizeLinkedInUrl(r.linkedin_url || '');
      if (!normUrl || existingUrls[normUrl]) continue;
      existingUrls[normUrl] = true;
      toWrite.push([
        '',
        String(serial || ''),
        _qc().sanitizeSpreadsheetCell(companyName),
        makeRichLink(r.name, normUrl),
        _qc().sanitizeSpreadsheetCell(r.designation || 'Talent acquisition'),
        'Profile evidence',
        normUrl
      ]);
    }
    if (toWrite.length === 0) return { ok: true, added: 0 };

    var startRow = Math.max(4, lastRow + 1);
    for (var w = 0; w < toWrite.length; w++) {
      var rowNum = startRow + w;
      var rowItems = toWrite[w];
      sheet.getRange(rowNum, 1, 1, 7).setValues([[
        rowItems[0], rowItems[1], rowItems[2], '', rowItems[4], rowItems[5], rowItems[6]
      ]]);
      sheet.getRange(rowNum, 4).setRichTextValue(rowItems[3]);
    }
    _log().info('SheetsWriter', 'Appended HR profiles to sub-tab', { company: companyName, added: toWrite.length });
    return { ok: true, added: toWrite.length };
  }

  /**
   * Appends newly discovered recruitment emails to the "Employer emails" tab (3-row header block).
   * Row 3 Headers: ["x", "No.", "Company", "Email", "Purpose", "When to use it", "Source", "Careers"]
   */
  function appendEmployerEmails(serial, companyName, emails, careerPortal) {
    if (typeof SpreadsheetApp === 'undefined' || !emails || emails.length === 0) return { ok: true, added: 0 };
    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheet = ss.getSheetByName('Employer emails');
    if (!sheet) return { ok: false, reason: 'Employer emails tab not found' };

    var lastRow = sheet.getLastRow();
    var existingEmails = {};
    if (lastRow >= 4) {
      var emVals = sheet.getRange(4, 4, lastRow - 3, 1).getValues();
      for (var i = 0; i < emVals.length; i++) {
        var em = String(emVals[i][0] || '').trim().toLowerCase();
        if (em) existingEmails[em] = true;
      }
    }

    var toAdd = [];
    for (var j = 0; j < emails.length; j++) {
      var e = String(emails[j] || '').trim().toLowerCase();
      if (!e || existingEmails[e]) continue;
      existingEmails[e] = true;
      toAdd.push(e);
    }
    if (toAdd.length === 0) return { ok: true, added: 0 };

    var startRow = Math.max(4, lastRow + 1);
    for (var w = 0; w < toAdd.length; w++) {
      var rowNum = startRow + w;
      sheet.getRange(rowNum, 1, 1, 8).setValues([[
        '',
        String(serial || ''),
        _qc().sanitizeSpreadsheetCell(companyName),
        _qc().sanitizeSpreadsheetCell(toAdd[w]),
        'Enquiries',
        'Publicly published careers contact on the company website.',
        'Employer source',
        ''
      ]]);
      if (careerPortal && _qc().isSafeExternalUrl(careerPortal)) {
        sheet.getRange(rowNum, 8).setRichTextValue(makeRichLink('Open careers', careerPortal));
      }
    }
    _log().info('SheetsWriter', 'Appended employer emails to sub-tab', { company: companyName, added: toAdd.length });
    return { ok: true, added: toAdd.length };
  }

  /**
   * Appends newly discovered entry-level India roles to the "India roles" tab (3-row header block).
   * Row 3 Headers: ["x", "No.", "Company", "Job listing", "Location", "Experience and application notes", "Evidence", "All openings"]
   */
  function appendIndiaRoles(serial, companyName, roles, defaultLocation, careerPortal) {
    if (typeof SpreadsheetApp === 'undefined' || !roles || roles.length === 0) return { ok: true, added: 0 };
    var ss = SpreadsheetApp.openById(_cfg().SPREADSHEET_ID);
    var sheet = ss.getSheetByName('India roles');
    if (!sheet) return { ok: false, reason: 'India roles tab not found' };

    var lastRow = sheet.getLastRow();
    var existingKeys = {};
    if (lastRow >= 4) {
      var exVals = sheet.getRange(4, 3, lastRow - 3, 2).getValues();
      for (var i = 0; i < exVals.length; i++) {
        var k = String(exVals[i][0] || '').trim().toLowerCase() + '|' + String(exVals[i][1] || '').trim().toLowerCase();
        existingKeys[k] = true;
      }
    }

    var toAdd = [];
    for (var j = 0; j < roles.length; j++) {
      var role = roles[j];
      if (!role || !role.title) continue;
      var key = String(companyName).trim().toLowerCase() + '|' + String(role.title).trim().toLowerCase();
      if (existingKeys[key]) continue;
      existingKeys[key] = true;
      toAdd.push(role);
    }
    if (toAdd.length === 0) return { ok: true, added: 0 };

    var startRow = Math.max(4, lastRow + 1);
    for (var w = 0; w < toAdd.length; w++) {
      var rowNum = startRow + w;
      var rl = toAdd[w];
      sheet.getRange(rowNum, 1, 1, 8).setValues([[
        '',
        String(serial || ''),
        _qc().sanitizeSpreadsheetCell(companyName),
        '',
        _qc().sanitizeSpreadsheetCell(rl.location || defaultLocation || 'India'),
        'Entry-level / fresher / intern listing detected automatically.',
        'Career portal / ATS',
        ''
      ]]);
      sheet.getRange(rowNum, 4).setRichTextValue(makeRichLink(rl.title, rl.url || careerPortal));
      if (careerPortal && _qc().isSafeExternalUrl(careerPortal)) {
        sheet.getRange(rowNum, 8).setRichTextValue(makeRichLink('Careers', careerPortal));
      }
    }
    _log().info('SheetsWriter', 'Appended India roles to sub-tab', { company: companyName, added: toAdd.length });
    return { ok: true, added: toAdd.length };
  }

  return {
    buildHeaderMap: buildHeaderMap,
    formatWebsiteLabel: formatWebsiteLabel,
    makeMultiLinkCell: makeMultiLinkCell,
    restyleExistingSheet: restyleExistingSheet,
    readExistingCompanies: readExistingCompanies,
    consolidateToSevenColumns: consolidateToSevenColumns,
    appendVerifiedCompany: appendVerifiedCompany,
    fixMissingSerialNumbers: fixMissingSerialNumbers,
    appendHrProfiles: appendHrProfiles,
    appendEmployerEmails: appendEmployerEmails,
    appendIndiaRoles: appendIndiaRoles
  };
})();

if (typeof module !== 'undefined') {
  module.exports = SheetsWriter;
}
