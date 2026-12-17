/**
 * Central free-tier quota manager, caching layer, and exponential backoff helper.
 */
var QuotaManager = (function () {
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }
  function _log() { return typeof LoggerUtil !== 'undefined' ? LoggerUtil : require('./logger'); }

  var _memStore = {};

  function _readState() {
    var raw = _cfg().getProp('QUOTA_STATE_JSON', null);
    if (!raw && _memStore.QUOTA_STATE_JSON) raw = _memStore.QUOTA_STATE_JSON;
    try {
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function _writeState(state) {
    var json = JSON.stringify(state);
    _memStore.QUOTA_STATE_JSON = json;
    _cfg().setProp('QUOTA_STATE_JSON', json);
  }

  function _todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function _monthKey() {
    return new Date().toISOString().slice(0, 7);
  }

  function _getLimit(provider) {
    if (provider === 'gemini') {
      return { period: 'day', max: _cfg().getIntProp('GEMINI_RPD_LIMIT', _cfg().DEFAULTS.GEMINI_RPD_LIMIT) };
    }
    if (provider === 'tavily') {
      return { period: 'month', max: _cfg().getIntProp('TAVILY_MONTHLY_LIMIT', _cfg().DEFAULTS.TAVILY_MONTHLY_LIMIT) };
    }
    if (provider === 'urlfetch') {
      return { period: 'day', max: _cfg().getIntProp('URLFETCH_DAILY_LIMIT', _cfg().DEFAULTS.URLFETCH_DAILY_LIMIT) };
    }
    if (provider === 'hunter') {
      return { period: 'month', max: _cfg().getIntProp('HUNTER_MONTHLY_LIMIT', 25) };
    }
    return { period: 'day', max: 100 };
  }

  function canConsume(provider, units) {
    var countNeeded = units || 1;
    var state = _readState();
    var lim = _getLimit(provider);
    var bucket = lim.period === 'month' ? _monthKey() : _todayKey();
    var entry = state[provider];
    if (!entry || entry.bucket !== bucket) {
      return countNeeded <= lim.max;
    }
    if (entry.disabledUntil && Date.now() < entry.disabledUntil) {
      return false;
    }
    return (entry.used + countNeeded) <= lim.max;
  }

  function consume(provider, units) {
    var countNeeded = units || 1;
    var state = _readState();
    var lim = _getLimit(provider);
    var bucket = lim.period === 'month' ? _monthKey() : _todayKey();
    var entry = state[provider];
    if (!entry || entry.bucket !== bucket) {
      entry = { bucket: bucket, used: 0, disabledUntil: 0 };
    }
    if (entry.disabledUntil && Date.now() < entry.disabledUntil) {
      return { ok: false, reason: 'PROVIDER_COOLDOWN', used: entry.used, limit: lim.max };
    }
    if (entry.used + countNeeded > lim.max) {
      _log().warn('QuotaManager', 'Quota limit reached for ' + provider, { used: entry.used, limit: lim.max });
      return { ok: false, reason: 'QUOTA_EXHAUSTED', used: entry.used, limit: lim.max };
    }
    entry.used += countNeeded;
    state[provider] = entry;
    _writeState(state);
    return { ok: true, used: entry.used, limit: lim.max };
  }

  function disableTemporarily(provider, cooldownMs, reason) {
    var state = _readState();
    var lim = _getLimit(provider);
    var bucket = lim.period === 'month' ? _monthKey() : _todayKey();
    var entry = state[provider] || { bucket: bucket, used: 0 };
    entry.disabledUntil = Date.now() + (cooldownMs || 3600000);
    entry.lastReason = reason || 'Rate limited or blocked';
    state[provider] = entry;
    _writeState(state);
    _log().warn('QuotaManager', 'Temporarily disabled ' + provider, { reason: entry.lastReason, cooldownMs: cooldownMs });
  }

  function getUsageSummary() {
    var state = _readState();
    var providers = ['gemini', 'tavily', 'urlfetch', 'hunter'];
    var out = {};
    for (var i = 0; i < providers.length; i++) {
      var p = providers[i];
      var lim = _getLimit(p);
      var bucket = lim.period === 'month' ? _monthKey() : _todayKey();
      var entry = state[p];
      var used = (entry && entry.bucket === bucket) ? entry.used : 0;
      out[p] = {
        used: used,
        limit: lim.max,
        period: lim.period,
        remaining: Math.max(0, lim.max - used),
        disabled: !!(entry && entry.disabledUntil && Date.now() < entry.disabledUntil)
      };
    }
    return out;
  }

  function resetForTests() {
    _memStore = {};
    _writeState({});
  }

  function sleepMs(ms) {
    if (typeof Utilities !== 'undefined' && typeof Utilities.sleep === 'function') {
      Utilities.sleep(ms);
    }
  }

  function withBackoff(fn, maxRetries) {
    var attempts = maxRetries || 3;
    var delay = 800;
    for (var i = 0; i < attempts; i++) {
      var res = fn(i);
      if (res && res.status !== 429 && res.status < 500) {
        return res;
      }
      if (i < attempts - 1) {
        sleepMs(delay);
        delay = Math.min(delay * 2, 8000);
      }
    }
    return { status: 429, error: 'Max retries exceeded' };
  }

  return {
    canConsume: canConsume,
    consume: consume,
    disableTemporarily: disableTemporarily,
    getUsageSummary: getUsageSummary,
    resetForTests: resetForTests,
    withBackoff: withBackoff
  };
})();

if (typeof module !== 'undefined') {
  module.exports = QuotaManager;
}
