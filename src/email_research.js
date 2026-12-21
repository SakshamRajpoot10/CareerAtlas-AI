/**
 * Agent 07 — Publicly published recruitment email extraction.
 * Never guesses email patterns or collects private personal emails.
 */
var EmailResearch = (function () {
  function _net() { return typeof NetClient !== 'undefined' ? NetClient : require('./net_client'); }
  function _dedup() { return typeof Deduplication !== 'undefined' ? Deduplication : require('./deduplication'); }
  function _emailVal() { return typeof EmailValidation !== 'undefined' ? EmailValidation : require('./email_validation'); }

  var EMAIL_EXTRACT_REGEX = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
  var RECRUIT_PREFIX_REGEX = /^(careers|jobs|hiring|talent|talentacquisition|recruit|recruiting|recruitment|hr|campus|internships?|people|peopleops|apply|resumes?|joinus|workwithus)@/i;

  function extractEmailsFromText(text) {
    var decoded = String(text || '')
      .replace(/mailto:/gi, ' ')
      .replace(/\s*\[at\]\s*/gi, '@')
      .replace(/\s*\(at\)\s*/gi, '@')
      .replace(/\s*\[dot\]\s*/gi, '.')
      .replace(/\s*\(dot\)\s*/gi, '.');
    var matches = decoded.match(EMAIL_EXTRACT_REGEX) || [];
    return _dedup().deduplicateEmails(matches);
  }

  function _filterCompanyRecruitEmails(rawCandidates, domain, officialWebsite) {
    var out = [];
    for (var i = 0; i < rawCandidates.length; i++) {
      var e = rawCandidates[i];
      var eDomain = e.split('@')[1] || '';
      if (domain && (eDomain === domain || eDomain.endsWith('.' + domain))) {
        var check = _emailVal().validateEmailRecord(e, {
          isOfficialPublished: true,
          sourceUrl: officialWebsite,
          skipDns: true
        });
        if (check.valid && RECRUIT_PREFIX_REGEX.test(e)) {
          out.push(e);
        }
      }
    }
    return out;
  }

  function findRecruitmentEmails(companyName, officialWebsite, careerHtml, homepageHtml) {
    var domain = _dedup().canonicalDomain(officialWebsite);
    var combinedHtml = String(careerHtml || '') + '\n' + String(homepageHtml || '');
    var companyEmails = _filterCompanyRecruitEmails(extractEmailsFromText(combinedHtml), domain, officialWebsite);

    // Zero-Tavily-cost direct page probing for contact/careers/about pages
    if (companyEmails.length === 0 && officialWebsite) {
      var originMatch = String(officialWebsite).match(/^(https?:\/\/[^\/]+)/i);
      if (originMatch) {
        var origin = originMatch[1];
        var paths = ['/contact', '/contact-us', '/about', '/about-us', '/careers'];
        for (var p = 0; p < paths.length && companyEmails.length === 0; p++) {
          var pageRes = _net().safeFetch(origin + paths[p]);
          if (pageRes.ok && pageRes.body) {
            companyEmails = _filterCompanyRecruitEmails(extractEmailsFromText(pageRes.body), domain, origin + paths[p]);
          }
        }
      }
    }

    // Optional authorized search for published hiring emails if still none found
    if (companyEmails.length === 0 && domain) {
      var searchRes = _net().tavilySearch('"' + domain + '" ("careers@" OR "jobs@" OR "hiring@" OR "talent@" OR "recruitment@")', 4);
      if (searchRes.ok) {
        for (var j = 0; j < searchRes.results.length; j++) {
          var found = extractEmailsFromText(searchRes.results[j].content || '');
          for (var k = 0; k < found.length; k++) {
            var em = found[k];
            if (em.endsWith('@' + domain) && !_emailVal().isNonRecruitmentInbox(em)) {
              companyEmails.push(em);
            }
          }
        }
      }
    }

    return _dedup().deduplicateEmails(companyEmails);
  }

  return {
    extractEmailsFromText: extractEmailsFromText,
    findRecruitmentEmails: findRecruitmentEmails
  };
})();

if (typeof module !== 'undefined') {
  module.exports = EmailResearch;
}
