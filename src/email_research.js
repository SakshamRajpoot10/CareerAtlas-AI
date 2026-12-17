/**
 * Agent 07 — Publicly published recruitment email extraction.
 * Never guesses email patterns or collects private personal emails.
 */
var EmailResearch = (function () {
  function _net() { return typeof NetClient !== 'undefined' ? NetClient : require('./net_client'); }
  function _dedup() { return typeof Deduplication !== 'undefined' ? Deduplication : require('./deduplication'); }
  function _emailVal() { return typeof EmailValidation !== 'undefined' ? EmailValidation : require('./email_validation'); }

  var EMAIL_EXTRACT_REGEX = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

  function extractEmailsFromText(text) {
    var matches = String(text || '').match(EMAIL_EXTRACT_REGEX) || [];
    return _dedup().deduplicateEmails(matches);
  }

  function findRecruitmentEmails(companyName, officialWebsite, careerHtml) {
    var domain = _dedup().canonicalDomain(officialWebsite);
    var rawCandidates = extractEmailsFromText(careerHtml);

    // Filter to company domain & recruitment-relevant addresses
    var companyEmails = [];
    for (var i = 0; i < rawCandidates.length; i++) {
      var e = rawCandidates[i];
      var eDomain = e.split('@')[1] || '';
      if (domain && (eDomain === domain || eDomain.endsWith('.' + domain))) {
        var check = _emailVal().validateEmailRecord(e, {
          isOfficialPublished: true,
          sourceUrl: officialWebsite,
          skipDns: true
        });
        if (check.valid && /^(careers|jobs|hiring|talent|recruit|recruitment|hr|campus|internships?|people|apply)@/i.test(e)) {
          companyEmails.push(e);
        }
      }
    }

    // Optional authorized search for published hiring emails if none found on career page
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
