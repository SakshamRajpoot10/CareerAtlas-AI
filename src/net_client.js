/**
 * Shared safe HTTP fetch, Tavily Search API, and Gemini API client with quota & backoff.
 */
var NetClient = (function () {
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }
  function _log() { return typeof LoggerUtil !== 'undefined' ? LoggerUtil : require('./logger'); }
  function _quota() { return typeof QuotaManager !== 'undefined' ? QuotaManager : require('./quota_manager'); }
  function _qc() { return typeof QualityControl !== 'undefined' ? QualityControl : require('./quality_control'); }

  var _domainCooldowns = {};

  function _extractHost(url) {
    var m = String(url || '').match(/^https?:\/\/([^\/:?#]+)/i);
    return m ? m[1].toLowerCase() : '';
  }

  function safeFetch(url, options) {
    if (!_qc().isSafeExternalUrl(url)) {
      return { ok: false, status: 0, error: 'Blocked unsafe URL: ' + url };
    }
    if (typeof UrlFetchApp === 'undefined') {
      return { ok: false, status: 0, error: 'UrlFetchApp unavailable outside Apps Script' };
    }
    var host = _extractHost(url);
    if (host && _domainCooldowns[host] && Date.now() < _domainCooldowns[host]) {
      return { ok: false, status: 429, error: 'DOMAIN_COOLDOWN: ' + host };
    }
    var opts = Object.assign({
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: true
    }, options || {});
    var skipQuota = !!opts.skipQuota;
    delete opts.skipQuota;

    if (!skipQuota) {
      var qRes = _quota().consume('urlfetch', 1);
      if (!qRes.ok) {
        return { ok: false, status: 429, error: qRes.reason };
      }
    }

    var retries = typeof opts.retries === 'number' ? opts.retries : 1;
    delete opts.retries;

    return _quota().withBackoff(function () {
      try {
        var resp = UrlFetchApp.fetch(url, opts);
        var code = resp.getResponseCode();
        var text = resp.getContentText() || '';
        var maxBytes = opts.maxBytes || _cfg().DEFAULTS.MAX_RESPONSE_BYTES;
        if (text.length > maxBytes) {
          text = text.slice(0, maxBytes);
        }
        // Isolate HTTP 429 per domain so one rate-limiting website never halts the entire pipeline
        if (code === 429 && host) {
          _domainCooldowns[host] = Date.now() + 120000;
          _log().warn('NetClient', 'Per-domain 429 cooldown applied', { host: host });
          return { ok: false, status: code, body: text, error: 'DOMAIN_RATE_LIMITED' };
        }
        return { ok: code >= 200 && code < 400, status: code, body: text };
      } catch (e) {
        return { ok: false, status: 500, error: e.message };
      }
    }, retries);
  }

  function _selectTavilyKey() {
    var key1 = _cfg().getProp('TAVILY_API_KEY', null);
    var key2 = _cfg().getProp('TAVILY_API_KEY_2', null);
    if (key1 && _quota().canConsume('tavily_key1', 1)) {
      return { key: key1, provider: 'tavily_key1' };
    }
    if (key2 && _quota().canConsume('tavily_key2', 1)) {
      return { key: key2, provider: 'tavily_key2' };
    }
    return null;
  }

  function tavilySearch(query, maxResults) {
    var selected = _selectTavilyKey();
    if (!selected) {
      var hasAnyKey = !!(_cfg().getProp('TAVILY_API_KEY', null) || _cfg().getProp('TAVILY_API_KEY_2', null));
      return { ok: false, reason: hasAnyKey ? 'QUOTA_EXHAUSTED' : 'NO_TAVILY_KEY', results: [] };
    }
    if (!_quota().canConsume('tavily_daily', 1)) {
      return { ok: false, reason: 'DAILY_PACING_LIMIT', results: [] };
    }
    if (typeof UrlFetchApp === 'undefined') {
      return { ok: false, reason: 'UrlFetchApp unavailable', results: [] };
    }
    var qRes = _quota().consume('tavily', 1);
    if (!qRes.ok) {
      return { ok: false, reason: qRes.reason, results: [] };
    }
    _quota().consume(selected.provider, 1);

    var payload = {
      api_key: selected.key,
      query: query,
      search_depth: 'basic',
      max_results: maxResults || 5,
      include_answer: false
    };
    var res = safeFetch('https://api.tavily.com/search', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      skipQuota: true,
      retries: 1
    });
    if (!res.ok) {
      if (res.status === 429 || res.status === 432) {
        _quota().disableTemporarily(selected.provider, 3600000, 'Tavily HTTP ' + res.status);
        // Try immediate failover to the other key if available
        var backup = _selectTavilyKey();
        if (backup && backup.provider !== selected.provider) {
          payload.api_key = backup.key;
          var retryRes = safeFetch('https://api.tavily.com/search', {
            method: 'post',
            contentType: 'application/json',
            payload: JSON.stringify(payload),
            skipQuota: true,
            retries: 1
          });
          if (retryRes.ok) {
            _quota().consume(backup.provider, 1);
            try {
              return { ok: true, results: JSON.parse(retryRes.body).results || [] };
            } catch (e2) {}
          }
        }
      }
      _log().warn('NetClient', 'Tavily search failed', { key: selected.provider, status: res.status, error: res.error });
      return { ok: false, reason: 'HTTP_' + res.status, results: [] };
    }
    try {
      var parsed = JSON.parse(res.body);
      return { ok: true, results: parsed.results || [] };
    } catch (e) {
      return { ok: false, reason: 'PARSE_ERROR', results: [] };
    }
  }

  function _extractJsonObject(text) {
    if (!text) return null;
    var trimmed = String(text).trim();
    try {
      return JSON.parse(trimmed);
    } catch (e) {}
    var fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch) {
      try { return JSON.parse(fenceMatch[1].trim()); } catch (e2) {}
    }
    var start = trimmed.indexOf('{');
    var end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(trimmed.slice(start, end + 1)); } catch (e3) {}
    }
    return null;
  }

  function callGeminiJson(promptText) {
    var apiKey = _cfg().getProp('GEMINI_API_KEY', null);
    if (!apiKey) {
      return { ok: false, reason: 'NO_GEMINI_KEY', data: null };
    }
    var qRes = _quota().consume('gemini', 1);
    if (!qRes.ok) {
      return { ok: false, reason: qRes.reason, data: null };
    }
    if (typeof UrlFetchApp === 'undefined') {
      return { ok: false, reason: 'UrlFetchApp unavailable', data: null };
    }

    var model = _cfg().getProp('GEMINI_MODEL', _cfg().DEFAULTS.GEMINI_MODEL);
    var modelsToTry = [model];
    if (model !== 'gemini-flash-latest') modelsToTry.push('gemini-flash-latest');

    var body = {
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    };

    var res = { ok: false, status: 0, body: '' };
    for (var m = 0; m < modelsToTry.length; m++) {
      var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(modelsToTry[m]) + ':generateContent';
      res = _quota().withBackoff(function () {
        try {
          var resp = UrlFetchApp.fetch(endpoint, {
            method: 'post',
            headers: { 'x-goog-api-key': apiKey },
            contentType: 'application/json',
            payload: JSON.stringify(body),
            muteHttpExceptions: true
          });
          var code = resp.getResponseCode();
          if (code === 429) {
            _quota().disableTemporarily('gemini', 300000, 'Gemini HTTP 429');
          }
          return { ok: code >= 200 && code < 300, status: code, body: resp.getContentText() };
        } catch (e) {
          return { ok: false, status: 500, error: e.message, body: '' };
        }
      }, 2);
      if (res.ok) break;
    }

    if (!res.ok) {
      _log().warn('NetClient', 'Gemini API error', { status: res.status, error: res.error });
      return { ok: false, reason: 'GEMINI_HTTP_' + res.status, data: null };
    }

    try {
      var json = JSON.parse(res.body);
      var text = json.candidates[0].content.parts[0].text;
      var parsed = _extractJsonObject(text);
      if (!parsed) {
        return { ok: false, reason: 'MALFORMED_AI_JSON', data: null };
      }
      return { ok: true, data: parsed };
    } catch (e) {
      _log().warn('NetClient', 'Malformed Gemini JSON response', { error: e.message });
      return { ok: false, reason: 'MALFORMED_AI_JSON', data: null };
    }
  }

  /**
   * Calls Gemini with Google Search grounding (zero Tavily credits).
   * Returns { ok, data, sources, reason }.
   */
  function callGeminiWithSearch(promptText) {
    var apiKey = _cfg().getProp('GEMINI_API_KEY', null);
    if (!apiKey) {
      return { ok: false, reason: 'NO_GEMINI_KEY', data: null, sources: [] };
    }
    if (!_quota().canConsume('gemini_grounding', 1)) {
      return { ok: false, reason: 'GROUNDING_COOLDOWN', data: null, sources: [] };
    }
    if (!_quota().canConsume('gemini', 1)) {
      return { ok: false, reason: 'QUOTA_EXHAUSTED', data: null, sources: [] };
    }
    if (typeof UrlFetchApp === 'undefined') {
      return { ok: false, reason: 'UrlFetchApp unavailable', data: null, sources: [] };
    }

    var model = _cfg().getProp('GEMINI_MODEL', _cfg().DEFAULTS.GEMINI_MODEL);
    var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent';

    var body = {
      contents: [{ parts: [{ text: promptText }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.1 }
    };

    var res = { ok: false, status: 0, body: '' };
    try {
      var resp = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        headers: { 'x-goog-api-key': apiKey },
        contentType: 'application/json',
        payload: JSON.stringify(body),
        muteHttpExceptions: true
      });
      var code = resp.getResponseCode();
      if (code === 429) {
        // Free-tier Search Grounding often returns 429; isolate its cooldown for 6 hours
        // without disabling normal callGeminiJson!
        _quota().disableTemporarily('gemini_grounding', 6 * 3600 * 1000, 'Grounding HTTP 429');
        return { ok: false, reason: 'GEMINI_GROUNDED_HTTP_429', data: null, sources: [] };
      }
      res = { ok: code >= 200 && code < 300, status: code, body: resp.getContentText() };
    } catch (e) {
      return { ok: false, reason: 'GEMINI_GROUNDED_ERR', data: null, sources: [] };
    }

    if (!res.ok) {
      _log().warn('NetClient', 'Gemini Search Grounding error', { status: res.status });
      return { ok: false, reason: 'GEMINI_GROUNDED_HTTP_' + res.status, data: null, sources: [] };
    }
    _quota().consume('gemini', 1);

    try {
      var json = JSON.parse(res.body);
      var cand = json.candidates && json.candidates[0];
      var text = cand && cand.content && cand.content.parts && cand.content.parts[0] ? cand.content.parts[0].text : '';
      var sources = [];
      var chunks = cand && cand.groundingMetadata && cand.groundingMetadata.groundingChunks;
      if (Array.isArray(chunks)) {
        for (var i = 0; i < chunks.length; i++) {
          if (chunks[i].web && chunks[i].web.uri) {
            sources.push({ url: chunks[i].web.uri, title: chunks[i].web.title || '' });
          }
        }
      }
      var parsed = _extractJsonObject(text);
      return { ok: true, data: parsed, text: text, sources: sources };
    } catch (e) {
      _log().warn('NetClient', 'Failed parsing Gemini grounded response', { error: e.message });
      return { ok: false, reason: 'MALFORMED_GROUNDED_RESPONSE', data: null, sources: [] };
    }
  }

  return {
    safeFetch: safeFetch,
    tavilySearch: tavilySearch,
    callGeminiJson: callGeminiJson,
    callGeminiWithSearch: callGeminiWithSearch
  };
})();

if (typeof module !== 'undefined') {
  module.exports = NetClient;
}
