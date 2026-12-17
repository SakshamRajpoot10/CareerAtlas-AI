/**
 * Agent 09 — Entry-level (0–2 yrs / fresher / intern) job market research on career portals & public ATS APIs.
 */
var JobResearch = (function () {
  function _net() { return typeof NetClient !== 'undefined' ? NetClient : require('./net_client'); }

  var ENTRY_KEYWORDS = /\b(intern|internship|fresher|graduate|trainee|get|associate software|junior|entry[\s-]level|0[\s-]2\s*years?|sde[\s-]?1|sde[\s-]?i)\b/i;

  function checkEntryLevelRoles(careerPortalUrl, careerHtml) {
    if (!careerPortalUrl) {
      return { status: 'NO_CURRENT_VACANCY', roles: [] };
    }

    // Greenhouse public API
    var ghMatch = careerPortalUrl.match(/boards\.greenhouse\.io\/([a-z0-9_-]+)/i);
    if (ghMatch) {
      var ghRes = _net().safeFetch('https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(ghMatch[1]) + '/jobs');
      if (ghRes.ok) {
        try {
          var jobs = JSON.parse(ghRes.body).jobs || [];
          var matched = jobs.filter(function (j) {
            return ENTRY_KEYWORDS.test(j.title || '') && /india|bengaluru|bangalore|hyderabad|pune|delhi|noida|gurugram|mumbai|chennai|remote/i.test((j.location && j.location.name) || '');
          });
          if (matched.length > 0) {
            return {
              status: 'CONFIRMED_ACTIVE_VACANCY',
              roles: matched.slice(0, 5).map(function (j) { return { title: j.title, url: j.absolute_url }; })
            };
          }
          return { status: 'GENERAL_RECRUITMENT_PORTAL', roles: [] };
        } catch (e) {}
      }
    }

    // Lever public API
    var lvMatch = careerPortalUrl.match(/jobs\.lever\.co\/([a-z0-9_-]+)/i);
    if (lvMatch) {
      var lvRes = _net().safeFetch('https://api.lever.co/v0/postings/' + encodeURIComponent(lvMatch[1]) + '?mode=json');
      if (lvRes.ok) {
        try {
          var postings = JSON.parse(lvRes.body) || [];
          var lvMatched = postings.filter(function (p) {
            return ENTRY_KEYWORDS.test(p.text || '');
          });
          if (lvMatched.length > 0) {
            return {
              status: 'CONFIRMED_ACTIVE_VACANCY',
              roles: lvMatched.slice(0, 5).map(function (p) { return { title: p.text, url: p.hostedUrl }; })
            };
          }
          return { status: 'GENERAL_RECRUITMENT_PORTAL', roles: [] };
        } catch (e) {}
      }
    }

    if (careerHtml && ENTRY_KEYWORDS.test(careerHtml)) {
      return { status: 'CONFIRMED_ACTIVE_VACANCY', roles: [] };
    }
    return { status: 'GENERAL_RECRUITMENT_PORTAL', roles: [] };
  }

  return {
    checkEntryLevelRoles: checkEntryLevelRoles
  };
})();

if (typeof module !== 'undefined') {
  module.exports = JobResearch;
}
