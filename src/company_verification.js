/**
 * Agent 03 — Company identity, website ownership, and India presence verification.
 */
var CompanyVerification = (function () {
  function _net() { return typeof NetClient !== 'undefined' ? NetClient : require('./net_client'); }
  function _qc() { return typeof QualityControl !== 'undefined' ? QualityControl : require('./quality_control'); }
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }

  var PARKED_SIGNATURES = [
    'domain is for sale', 'buy this domain', 'parked free', 'sedoparking',
    'godaddy.com/domain', 'hugedomains', 'this domain may be for sale'
  ];

  function isParkedDomainHtml(html) {
    var low = String(html || '').toLowerCase();
    for (var i = 0; i < PARKED_SIGNATURES.length; i++) {
      if (low.indexOf(PARKED_SIGNATURES[i]) !== -1) return true;
    }
    return false;
  }

  function hasIndiaSignal(text) {
    var low = String(text || '').toLowerCase();
    for (var i = 0; i < _cfg().INDIA_HUBS.length; i++) {
      if (low.indexOf(_cfg().INDIA_HUBS[i].toLowerCase()) !== -1) return true;
    }
    return /\bindia\b/.test(low);
  }

  function verifyCompany(candidate) {
    var url = candidate.official_website || candidate.hint_website;
    if (!url || !_qc().isSafeExternalUrl(url)) {
      var searchRes = _net().tavilySearch('"' + candidate.company_name + '" official website India', 5);
      if (searchRes.ok && searchRes.results.length > 0) {
        url = searchRes.results[0].url;
      }
    }
    if (!url || !_qc().isSafeExternalUrl(url)) {
      return { verified: false, reason: 'NO_VALID_WEBSITE' };
    }

    var page = _net().safeFetch(url);
    if (!page.ok) {
      return { verified: false, reason: 'WEBSITE_UNREACHABLE_HTTP_' + page.status };
    }
    if (isParkedDomainHtml(page.body)) {
      return { verified: false, reason: 'PARKED_DOMAIN' };
    }

    var cleanText = _qc().sanitizeUntrustedWebText(page.body, 6000);
    var indiaInSite = hasIndiaSignal(cleanText);

    // Confirm India presence via website text or authorized search
    var indiaSources = [];
    if (indiaInSite) indiaSources.push(url);

    if (!indiaInSite) {
      // Zero-Tavily fallback 1: check /about and /contact pages directly
      var originMatch = String(url).match(/^(https?:\/\/[^\/]+)/i);
      if (originMatch) {
        var origin = originMatch[1];
        var checkPaths = ['/about', '/contact', '/careers'];
        for (var p = 0; p < checkPaths.length && indiaSources.length === 0; p++) {
          var sub = _net().safeFetch(origin + checkPaths[p]);
          if (sub.ok && sub.body && hasIndiaSignal(_qc().sanitizeUntrustedWebText(sub.body, 5000))) {
            indiaSources.push(origin + checkPaths[p]);
          }
        }
      }
    }

    if (indiaSources.length === 0) {
      var indSearch = _net().tavilySearch('"' + candidate.company_name + '" India office OR Bengaluru OR Hyderabad OR Pune OR Gurugram OR Noida', 3);
      if (indSearch.ok) {
        for (var i = 0; i < indSearch.results.length; i++) {
          var r = indSearch.results[i];
          if (hasIndiaSignal(r.content + ' ' + r.title)) {
            indiaSources.push(r.url);
          }
        }
      }
    }

    if (indiaSources.length === 0 && typeof _net().callGeminiWithSearch === 'function') {
      // Zero-Tavily fallback 2: Gemini Google Search grounding for India office confirmation
      var gInd = _net().callGeminiWithSearch(
        'Does "' + candidate.company_name + '" (' + url + ') have an office, engineering center, or active software hiring in India? ' +
        'Return ONLY JSON: {"confirmed": true|false, "cities": ["..."], "source_urls": ["https://..."]}.'
      );
      if (gInd.ok && gInd.data && gInd.data.confirmed === true) {
        var gSrcs = (Array.isArray(gInd.data.source_urls) && gInd.data.source_urls.length > 0)
          ? gInd.data.source_urls
          : (gInd.sources || []).map(function (s) { return s.url; }).slice(0, 2);
        if (gSrcs.length > 0) {
          indiaSources = gSrcs;
        }
      }
    }

    if (indiaSources.length === 0) {
      return { verified: false, reason: 'INDIA_PRESENCE_UNCONFIRMED' };
    }

    return {
      verified: true,
      company_name: candidate.company_name,
      official_website: url,
      homepage_html: page.body,
      india_presence: {
        confirmed: true,
        locations: [candidate.city || candidate.hint_city || 'India'],
        source_urls: indiaSources
      }
    };
  }

  return {
    isParkedDomainHtml: isParkedDomainHtml,
    hasIndiaSignal: hasIndiaSignal,
    verifyCompany: verifyCompany
  };
})();

if (typeof module !== 'undefined') {
  module.exports = CompanyVerification;
}
