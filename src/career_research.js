/**
 * Agent 04 — Official career portal and public ATS board discovery & validation.
 */
var CareerResearch = (function () {
  function _net() { return typeof NetClient !== 'undefined' ? NetClient : require('./net_client'); }
  function _qc() { return typeof QualityControl !== 'undefined' ? QualityControl : require('./quality_control'); }
  function _dedup() { return typeof Deduplication !== 'undefined' ? Deduplication : require('./deduplication'); }

  var ATS_PATTERNS = [
    /boards\.greenhouse\.io\/[a-z0-9_-]+/i,
    /job-boards\.greenhouse\.io\/[a-z0-9_-]+/i,
    /jobs\.lever\.co\/[a-z0-9_-]+/i,
    /jobs\.ashbyhq\.com\/[a-z0-9_-]+/i,
    /myworkdayjobs\.com/i,
    /careers\.smartrecruiters\.com\/[a-z0-9_-]+/i
  ];

  function extractCareerLinksFromHtml(baseUrl, html) {
    var matches = [];
    var linkRegex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    var m;
    while ((m = linkRegex.exec(String(html || ''))) !== null) {
      var href = m[1].trim();
      var anchor = m[2].replace(/<[^>]+>/g, '').trim().toLowerCase();
      if (/career|jobs|join\s*us|work\s*with\s*us|hiring|openings/i.test(href + ' ' + anchor)) {
        var resolved = resolveUrl(baseUrl, href);
        if (resolved && _qc().isSafeExternalUrl(resolved)) {
          matches.push(resolved);
        }
      }
    }
    return matches;
  }

  function resolveUrl(baseUrl, href) {
    if (!href || href.indexOf('javascript:') === 0 || href.indexOf('mailto:') === 0 || href.indexOf('#') === 0) {
      return null;
    }
    if (/^https?:\/\//i.test(href)) return href;
    var originMatch = String(baseUrl || '').match(/^(https?:\/\/[^\/]+)/i);
    if (!originMatch) return null;
    var origin = originMatch[1];
    if (href.indexOf('//') === 0) return 'https:' + href;
    if (href.indexOf('/') === 0) return origin + href;
    return origin + '/' + href;
  }

  function isTrustedCareerUrl(careerUrl, officialWebsite) {
    if (!_qc().isSafeExternalUrl(careerUrl)) return false;
    var carDomain = _dedup().canonicalDomain(careerUrl);
    var webDomain = _dedup().canonicalDomain(officialWebsite);
    if (carDomain && webDomain && (carDomain === webDomain || carDomain.endsWith('.' + webDomain))) {
      return true;
    }
    for (var i = 0; i < ATS_PATTERNS.length; i++) {
      if (ATS_PATTERNS[i].test(careerUrl)) return true;
    }
    return false;
  }

  function findCareerPortal(companyName, officialWebsite, homepageHtml) {
    var candidates = extractCareerLinksFromHtml(officialWebsite, homepageHtml);
    for (var i = 0; i < candidates.length; i++) {
      if (isTrustedCareerUrl(candidates[i], officialWebsite)) {
        var check = _net().safeFetch(candidates[i]);
        if (check.ok) {
          return { career_portal: candidates[i], html: check.body, source_url: candidates[i] };
        }
      }
    }

    // Fallback: authorized search for official career portal or ATS board
    var searchRes = _net().tavilySearch('"' + companyName + '" careers OR jobs site:' + _dedup().canonicalDomain(officialWebsite) + ' OR site:greenhouse.io OR site:lever.co OR site:ashbyhq.com', 5);
    if (searchRes.ok) {
      for (var j = 0; j < searchRes.results.length; j++) {
        var u = searchRes.results[j].url;
        if (isTrustedCareerUrl(u, officialWebsite)) {
          return { career_portal: u, html: '', source_url: u };
        }
      }
    }
    return { career_portal: null, html: '', source_url: null };
  }

  return {
    extractCareerLinksFromHtml: extractCareerLinksFromHtml,
    isTrustedCareerUrl: isTrustedCareerUrl,
    findCareerPortal: findCareerPortal
  };
})();

if (typeof module !== 'undefined') {
  module.exports = CareerResearch;
}
