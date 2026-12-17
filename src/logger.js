/**
 * Structured logger with automatic secret redaction and persistent execution ring-buffer.
 */
var LoggerUtil = (function () {
  var _buffer = [];
  var MAX_BUFFER = 200;

  function redact(text) {
    if (text === null || text === undefined) return '';
    var s = typeof text === 'string' ? text : JSON.stringify(text);
    // Redact Gemini keys (AIza..., AQ....), Tavily keys (tvly-...), Bearer tokens, key= query params
    s = s.replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_GEMINI_KEY]');
    s = s.replace(/AQ\.[0-9A-Za-z\-_]{20,}/g, '[REDACTED_GEMINI_KEY]');
    s = s.replace(/tvly-[0-9A-Za-z\-_]{12,}/g, '[REDACTED_TAVILY_KEY]');
    s = s.replace(/(Bearer\s+)[0-9A-Za-z\-_.]+/gi, '$1[REDACTED_TOKEN]');
    s = s.replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]');
    s = s.replace(/("api_key"\s*:\s*")[^"]+(")/gi, '$1[REDACTED]$2');
    return s;
  }

  function log(level, moduleName, message, meta) {
    var entry = {
      ts: new Date().toISOString(),
      level: level,
      module: moduleName,
      message: redact(message),
      meta: meta ? JSON.parse(redact(JSON.stringify(meta))) : undefined
    };
    _buffer.push(entry);
    if (_buffer.length > MAX_BUFFER) {
      _buffer.shift();
    }
    var line = '[' + entry.ts + '] [' + level + '] [' + moduleName + '] ' + entry.message +
      (entry.meta ? ' ' + JSON.stringify(entry.meta) : '');
    if (typeof Logger !== 'undefined' && typeof Logger.log === 'function') {
      Logger.log(line);
    } else if (typeof console !== 'undefined') {
      console.log(line);
    }
    return entry;
  }

  function info(mod, msg, meta) { return log('INFO', mod, msg, meta); }
  function warn(mod, msg, meta) { return log('WARN', mod, msg, meta); }
  function error(mod, msg, meta) { return log('ERROR', mod, msg, meta); }

  function getRecentLogs() { return _buffer.slice(); }
  function clearBuffer() { _buffer = []; }

  return {
    redact: redact,
    log: log,
    info: info,
    warn: warn,
    error: error,
    getRecentLogs: getRecentLogs,
    clearBuffer: clearBuffer
  };
})();

if (typeof module !== 'undefined') {
  module.exports = LoggerUtil;
}
