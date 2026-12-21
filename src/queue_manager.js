/**
 * Persistent research queue, dead-letter storage, and Drive-backed JSON store.
 */
var QueueManager = (function () {
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }
  function _log() { return typeof LoggerUtil !== 'undefined' ? LoggerUtil : require('./logger'); }

  var QUEUE_FILENAME = 'research_queue.json';
  var EVIDENCE_FILENAME = 'evidence_store.json';
  var _memQueue = { tasks: [], deadLetter: [], cursor: { industryIdx: 0, cityIdx: 0, sourceIdx: 0, auditRowIdx: 0 } };

  function _getOrCreateFolder() {
    if (typeof DriveApp === 'undefined') return null;
    var folderId = _cfg().getProp('PRIVATE_DRIVE_FOLDER_ID', null);
    if (folderId) {
      try {
        return DriveApp.getFolderById(folderId);
      } catch (e) {
        _log().warn('QueueManager', 'Stored folder ID invalid, recreating', { error: e.message });
      }
    }
    var folder = DriveApp.createFolder(_cfg().DEFAULTS.DRIVE_FOLDER_NAME);
    _cfg().setProp('PRIVATE_DRIVE_FOLDER_ID', folder.getId());
    return folder;
  }

  function readDriveJson(filename, defaultVal) {
    var folder = _getOrCreateFolder();
    if (!folder) return defaultVal;
    var files = folder.getFilesByName(filename);
    if (!files.hasNext()) return defaultVal;
    try {
      var text = files.next().getBlob().getDataAsString('UTF-8');
      return JSON.parse(text);
    } catch (e) {
      _log().error('QueueManager', 'Failed to parse Drive JSON ' + filename, { error: e.message });
      return defaultVal;
    }
  }

  function writeDriveJson(filename, obj) {
    var folder = _getOrCreateFolder();
    if (!folder) return false;
    var content = JSON.stringify(obj, null, 2);
    var files = folder.getFilesByName(filename);
    if (files.hasNext()) {
      files.next().setContent(content);
    } else {
      folder.createFile(filename, content, MimeType.PLAIN_TEXT);
    }
    return true;
  }

  function loadQueue() {
    if (typeof DriveApp !== 'undefined') {
      return readDriveJson(QUEUE_FILENAME, {
        tasks: [],
        deadLetter: [],
        cursor: { industryIdx: 0, cityIdx: 0, sourceIdx: 0, auditRowIdx: 0 }
      });
    }
    return _memQueue;
  }

  function saveQueue(q) {
    if (typeof DriveApp !== 'undefined') {
      return writeDriveJson(QUEUE_FILENAME, q);
    }
    _memQueue = q;
    return true;
  }

  function enqueueCandidates(candidates) {
    var q = loadQueue();
    var seenKeys = q.seenKeys || {};
    var existingNames = {};
    for (var i = 0; i < q.tasks.length; i++) {
      existingNames[String(q.tasks[i].company_name || '').toLowerCase().trim()] = true;
    }
    var added = 0;
    for (var j = 0; j < candidates.length; j++) {
      var c = candidates[j];
      var key = String(c.company_name || '').toLowerCase().trim();
      if (!key || existingNames[key] || seenKeys[key]) continue;
      existingNames[key] = true;
      q.tasks.push({
        id: 'task_' + Date.now() + '_' + j,
        company_name: c.company_name.trim(),
        hint_website: c.official_website || null,
        hint_city: c.city || null,
        hint_industry: c.industry || null,
        source_urls: c.source_urls || [],
        state: _cfg().TASK_STATES.DISCOVERED,
        attempts: 0,
        last_error: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
      added++;
    }
    saveQueue(q);
    return added;
  }

  function recoverStaleTasks(staleMs) {
    var threshold = staleMs || 15 * 60 * 1000; // 15 minutes
    var q = loadQueue();
    var states = _cfg().TASK_STATES;
    var now = Date.now();
    var recovered = 0;
    for (var i = q.tasks.length - 1; i >= 0; i--) {
      var t = q.tasks[i];
      if (t.state === states.RESEARCHING) {
        var updatedMs = t.updated_at ? Date.parse(t.updated_at) : 0;
        if (!updatedMs || (now - updatedMs) > threshold) {
          t.attempts = (t.attempts || 0) + 1;
          t.updated_at = new Date().toISOString();
          t.last_error = 'Recovered from stale RESEARCHING state';
          if (t.attempts >= 3) {
            t.state = states.REJECTED;
            q.deadLetter.push(t);
            q.tasks.splice(i, 1);
          } else {
            t.state = states.RETRY_PENDING;
          }
          recovered++;
        }
      }
    }
    if (recovered > 0) {
      saveQueue(q);
      _log().warn('QueueManager', 'Recovered stale RESEARCHING tasks', { count: recovered });
    }
    return recovered;
  }

  function compactQueue(maxSeen) {
    var cap = maxSeen || 2000;
    var q = loadQueue();
    var states = _cfg().TASK_STATES;
    q.seenKeys = q.seenKeys || {};
    var kept = [];
    var removed = 0;
    for (var i = 0; i < q.tasks.length; i++) {
      var t = q.tasks[i];
      if (t.state === states.WRITTEN || t.state === states.REJECTED) {
        var key = String(t.company_name || '').toLowerCase().trim();
        if (key) q.seenKeys[key] = t.updated_at || new Date().toISOString();
        removed++;
      } else {
        kept.push(t);
      }
    }
    // Trim seenKeys if over cap
    var keys = Object.keys(q.seenKeys);
    if (keys.length > cap) {
      keys.sort(function (a, b) {
        return String(q.seenKeys[a]).localeCompare(String(q.seenKeys[b]));
      });
      var toDrop = keys.length - cap;
      for (var k = 0; k < toDrop; k++) {
        delete q.seenKeys[keys[k]];
      }
    }
    // Cap deadLetter to 200 entries
    if (Array.isArray(q.deadLetter) && q.deadLetter.length > 200) {
      q.deadLetter = q.deadLetter.slice(q.deadLetter.length - 200);
    }
    if (removed > 0) {
      q.tasks = kept;
      saveQueue(q);
      _log().info('QueueManager', 'Compacted finished queue tasks', { removed: removed, remaining: kept.length });
    }
    return removed;
  }

  function isSeen(companyName) {
    var key = String(companyName || '').toLowerCase().trim();
    if (!key) return false;
    var q = loadQueue();
    if (q.seenKeys && q.seenKeys[key]) return true;
    for (var i = 0; i < q.tasks.length; i++) {
      if (String(q.tasks[i].company_name || '').toLowerCase().trim() === key) return true;
    }
    return false;
  }

  function getNextBatch(batchSize) {
    var q = loadQueue();
    var eligible = [];
    var states = _cfg().TASK_STATES;
    for (var i = 0; i < q.tasks.length && eligible.length < batchSize; i++) {
      var t = q.tasks[i];
      if (t.state === states.DISCOVERED || t.state === states.PENDING_RESEARCH || t.state === states.RETRY_PENDING) {
        eligible.push(t);
      }
    }
    return eligible;
  }

  function updateTaskState(taskId, newState, extra) {
    var q = loadQueue();
    var states = _cfg().TASK_STATES;
    for (var i = 0; i < q.tasks.length; i++) {
      if (q.tasks[i].id === taskId) {
        q.tasks[i].state = newState;
        q.tasks[i].updated_at = new Date().toISOString();
        if (extra) {
          if (extra.incrementAttempt) q.tasks[i].attempts = (q.tasks[i].attempts || 0) + 1;
          if (extra.error) q.tasks[i].last_error = extra.error;
          if (extra.result) q.tasks[i].result = extra.result;
        }
        // Move to dead-letter after 3 failed attempts
        if (q.tasks[i].state === states.RETRY_PENDING && q.tasks[i].attempts >= 3) {
          q.tasks[i].state = states.REJECTED;
          q.deadLetter.push(q.tasks[i]);
          q.tasks.splice(i, 1);
        }
        saveQueue(q);
        return true;
      }
    }
    return false;
  }

  return {
    readDriveJson: readDriveJson,
    writeDriveJson: writeDriveJson,
    loadQueue: loadQueue,
    saveQueue: saveQueue,
    enqueueCandidates: enqueueCandidates,
    recoverStaleTasks: recoverStaleTasks,
    compactQueue: compactQueue,
    isSeen: isSeen,
    getNextBatch: getNextBatch,
    updateTaskState: updateTaskState,
    EVIDENCE_FILENAME: EVIDENCE_FILENAME
  };
})();

if (typeof module !== 'undefined') {
  module.exports = QueueManager;
}
