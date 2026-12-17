/**
 * Agent 05 — Company LinkedIn profile discovery via website links & authorized search.
 * Never bypasses LinkedIn login, CAPTCHA, or access controls.
 */
var LinkedInResearch = (function () {
  function _net() { return typeof NetClient !== 'undefined' ? NetClient : require('./net_client'); }
  function _dedup() { return typeof Deduplication !== 'undefined' ? Deduplication : require('./deduplication'); }

  function extractCompanyLinkedInFromHtml(html) {
    var m = String(html || '').match(/https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/company\/[a-z0-9._-]+/i);
    return m ? _dedup().normalizeLinkedInUrl(m[0]) : null;
  }

  function findCompanyLinkedIn(companyName, officialWebsite, homepageHtml) {
    var fromSite = extractCompanyLinkedInFromHtml(homepageHtml);
    if (fromSite) {
      return { company_linkedin: fromSite, source_url: officialWebsite };
    }

    var searchRes = _net().tavilySearch('site:linkedin.com/company "' + companyName + '"', 5);
    if (!searchRes.ok) {
      return { company_linkedin: null, source_url: null };
    }

    var normTarget = _dedup().normalizeCompanyName(companyName);
    for (var i = 0; i < searchRes.results.length; i++) {
      var r = searchRes.results[i];
      if (/linkedin\.com\/company\//i.test(r.url)) {
        var titleNorm = _dedup().normalizeCompanyName(r.title || '');
        if (!normTarget || titleNorm.indexOf(normTarget) !== -1 || normTarget.indexOf(titleNorm) !== -1) {
          return { company_linkedin: _dedup().normalizeLinkedInUrl(r.url), source_url: r.url };
        }
      }
    }
    return { company_linkedin: null, source_url: null };
  }

  return {
    extractCompanyLinkedInFromHtml: extractCompanyLinkedInFromHtml,
    findCompanyLinkedIn: findCompanyLinkedIn
  };
})();

if (typeof module !== 'undefined') {
  module.exports = LinkedInResearch;
}
