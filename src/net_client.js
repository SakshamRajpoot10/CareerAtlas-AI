/**
 * Shared safe HTTP fetch, Tavily Search API, and Gemini API client with quota & backoff.
 */
var NetClient = (function () {
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }
  function _log() { return typeof LoggerUtil !== 'undefined' ? LoggerUtil : require('./logger'); }
  function _quota() { return typeof QuotaManager !== 'undefined' ? QuotaManager : require('./quota_manager'); }
  function _qc() { return typeof QualityControl !== 'undefined' ? QualityControl : require('./quality_control'); }

  function safeFetch(url, options) {
    if (!_qc().isSafeExternalUrl(url)) {
      return { ok: false, status: 0, error: 'Blocked unsafe URL: ' + url };
    }
    if (typeof UrlFetchApp === 'undefined') {
      return { ok: false, status: 0, error: 'UrlFetchApp unavailable outside Apps Script' };
    }
    var qRes = _quota().consume('urlfetch', 1);
    if (!qRes.ok) {
      return { ok: false, status: 429, error: qRes.reason };
    }

    var opts = Object.assign({
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: true
    }, options || {});

    return _quota().withBackoff(function () {
      try {
        var resp = UrlFetchApp.fetch(url, opts);
        var code = resp.getResponseCode();
        var text = resp.getContentText() || '';
        if (text.length > _cfg().DEFAULTS.MAX_RESPONSE_BYTES) {
          text = text.slice(0, _cfg().DEFAULTS.MAX_RESPONSE_BYTES);
        }
        if (code === 429) {
          _quota().disableTemporarily('urlfetch', 60000, 'HTTP 429');
        }
        return { ok: code >= 200 && code < 400, status: code, body: text };
      } catch (e) {
        return { ok: false, status: 500, error: e.message };
      }
    }, 2);
  }

  function tavilySearch(query, maxResults) {
    var apiKey = _cfg().getProp('TAVILY_API_KEY', null);
    if (!apiKey) {
      return { ok: false, reason: 'NO_TAVILY_KEY', results: [] };
    }
    var qRes = _quota().consume('tavily', 1);
    if (!qRes.ok) {
      return { ok: false, reason: qRes.reason, results: [] };
    }
    if (typeof UrlFetchApp === 'undefined') {
      return { ok: false, reason: 'UrlFetchApp unavailable', results: [] };
    }

    var payload = {
      api_key: apiKey,
      query: query,
      search_depth: 'basic',
      max_results: maxResults || 5,
      include_answer: false
    };
    var res = safeFetch('https://api.tavily.com/search', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload)
    });
    if (!res.ok) {
      _log().warn('NetClient', 'Tavily search failed', { status: res.status, error: res.error });
      return { ok: false, reason: 'HTTP_' + res.status, results: [] };
    }
    try {
      var parsed = JSON.parse(res.body);
      return { ok: true, results: parsed.results || [] };
    } catch (e) {
      return { ok: false, reason: 'PARSE_ERROR', results: [] };
    }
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
      }, 2);
      if (res.ok) break;
    }

    if (!res.ok) {
      _log().warn('NetClient', 'Gemini API error', { status: res.status });
      return { ok: false, reason: 'GEMINI_HTTP_' + res.status, data: null };
    }

    try {
      var json = JSON.parse(res.body);
      var text = json.candidates[0].content.parts[0].text;
      var parsed = JSON.parse(text);
      return { ok: true, data: parsed };
    } catch (e) {
      _log().warn('NetClient', 'Malformed Gemini JSON response', { error: e.message });
      return { ok: false, reason: 'MALFORMED_AI_JSON', data: null };
    }
  }

  return {
    safeFetch: safeFetch,
    tavilySearch: tavilySearch,
    callGeminiJson: callGeminiJson
  };
})();

if (typeof module !== 'undefined') {
  module.exports = NetClient;
}
