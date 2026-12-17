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
    var url = candidate.official_website;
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
        locations: [candidate.city || 'India'],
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
