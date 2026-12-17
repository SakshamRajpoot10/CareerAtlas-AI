/**
 * Agent 10 — Duplicate detection and normalization (company, domain, LinkedIn, HR, email).
 * Preserves distinct subsidiaries (e.g., Zomato vs Blinkit) when they have distinct brands/domains.
 */
var Deduplication = (function () {
  var LEGAL_SUFFIXES = /\b(private\s+limited|pvt\.?\s*ltd\.?|limited|ltd\.?|inc\.?|incorporated|corp\.?|corporation|llc|llp|gmbh|technologies|technology|solutions|systems|software|services|india)\b/gi;

  function normalizeCompanyName(name) {
    if (!name) return '';
    return String(name)
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(LEGAL_SUFFIXES, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function canonicalDomain(urlOrDomain) {
    if (!urlOrDomain) return '';
    var s = String(urlOrDomain).trim().toLowerCase();
    s = s.replace(/^https?:\/\//, '');
    s = s.split('/')[0].split('?')[0].split('#')[0];
    s = s.replace(/:\d+$/, '');
    s = s.replace(/^www\./, '');
    return s;
  }

  function normalizeLinkedInUrl(url) {
    if (!url) return '';
    var s = String(url).trim().toLowerCase();
    s = s.split('?')[0].split('#')[0];
    s = s.replace(/^http:\/\//, 'https://');
    s = s.replace(/^https:\/\/[a-z]{2,3}\.linkedin\.com/, 'https://www.linkedin.com');
    s = s.replace(/^https:\/\/linkedin\.com/, 'https://www.linkedin.com');
    s = s.replace(/\/+$/, '');
    return s;
  }

  function extractLinkedInSlug(url) {
    var norm = normalizeLinkedInUrl(url);
    var m = norm.match(/linkedin\.com\/(?:company|in)\/([^\/]+)/);
    return m ? m[1] : '';
  }

  function findDuplicateCompany(candidate, existingRecords) {
    var candName = normalizeCompanyName(candidate.company_name);
    var candDomain = canonicalDomain(candidate.official_website);
    var candLiSlug = extractLinkedInSlug(candidate.company_linkedin);

    for (var i = 0; i < existingRecords.length; i++) {
      var rec = existingRecords[i];
      var recName = normalizeCompanyName(rec.company_name);
      var recDomain = canonicalDomain(rec.official_website);
      var recLiSlug = extractLinkedInSlug(rec.company_linkedin);

      // 1. Exact normalized company name match
      if (candName && recName && candName === recName) {
        return { isDuplicate: true, matchType: 'NORMALIZED_NAME', existing: rec };
      }

      // 2. Exact LinkedIn company slug match (only if name isn't a known distinct subsidiary)
      if (candLiSlug && recLiSlug && candLiSlug === recLiSlug) {
        return { isDuplicate: true, matchType: 'LINKEDIN_SLUG', existing: rec };
      }

      // 3. Domain match: if domains match AND normalized names share a token or one is empty
      // Preserves distinct subsidiaries that share a parent domain only if names are clearly different
      if (candDomain && recDomain && candDomain === recDomain) {
        if (!candName || !recName || candName.indexOf(recName) !== -1 || recName.indexOf(candName) !== -1) {
          return { isDuplicate: true, matchType: 'CANONICAL_DOMAIN', existing: rec };
        }
      }
    }
    return { isDuplicate: false, matchType: null, existing: null };
  }

  function deduplicateRecruiters(recruiters) {
    var seen = {};
    var out = [];
    for (var i = 0; i < (recruiters || []).length; i++) {
      var r = recruiters[i];
      if (!r || !r.linkedin_url) continue;
      var normUrl = normalizeLinkedInUrl(r.linkedin_url);
      if (seen[normUrl]) continue;
      seen[normUrl] = true;
      var copy = Object.assign({}, r, { linkedin_url: normUrl });
      out.push(copy);
    }
    return out;
  }

  function deduplicateEmails(emails) {
    var seen = {};
    var out = [];
    for (var i = 0; i < (emails || []).length; i++) {
      var e = String(emails[i] || '').trim();
      if (!e) continue;
      var key = e.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      out.push(key);
    }
    return out;
  }

  return {
    normalizeCompanyName: normalizeCompanyName,
    canonicalDomain: canonicalDomain,
    normalizeLinkedInUrl: normalizeLinkedInUrl,
    extractLinkedInSlug: extractLinkedInSlug,
    findDuplicateCompany: findDuplicateCompany,
    deduplicateRecruiters: deduplicateRecruiters,
    deduplicateEmails: deduplicateEmails
  };
})();

if (typeof module !== 'undefined') {
  module.exports = Deduplication;
}
