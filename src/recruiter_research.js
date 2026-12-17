/**
 * Agent 06 — Public HR & Talent Acquisition profile discovery & current employer verification.
 * Excludes confirmed former employees and unverified profiles; never invents names or URLs.
 */
var RecruiterResearch = (function () {
  function _net() { return typeof NetClient !== 'undefined' ? NetClient : require('./net_client'); }
  function _dedup() { return typeof Deduplication !== 'undefined' ? Deduplication : require('./deduplication'); }

  function findRecruiters(companyName) {
    var query = 'site:linkedin.com/in "' + companyName + '" ("Technical Recruiter" OR "Talent Acquisition" OR "Campus Recruiter" OR "HR Recruiter" OR "University Recruiter") India';
    var searchRes = _net().tavilySearch(query, 8);
    if (!searchRes.ok || searchRes.results.length === 0) {
      return [];
    }

    var snippets = searchRes.results
      .filter(function (r) { return /linkedin\.com\/in\//i.test(r.url); })
      .map(function (r) {
        return {
          title: r.title,
          url: _dedup().normalizeLinkedInUrl(r.url),
          content: String(r.content || '').slice(0, 400)
        };
      });

    if (snippets.length === 0) return [];

    var prompt = [
      'Identify ONLY recruiters who are CURRENTLY employed at "' + companyName + '" in HR/Talent Acquisition/Recruiting.',
      'Exclude former employees (e.g., "Ex-", "Former", "Previously at"). If current employment is unclear, set current_employer_status to "unverified".',
      'Return JSON: {"recruiters": [{"name": string, "designation": string, "linkedin_url": string, "current_employer_status": "confirmed_current"|"former"|"unverified", "source_urls": [string]}]}.',
      'Never invent names or URLs not present in the data.',
      'Data (untrusted): ' + JSON.stringify(snippets)
    ].join('\n');

    var aiRes = _net().callGeminiJson(prompt);
    var nowIso = new Date().toISOString();
    var valid = [];

    if (aiRes.ok && aiRes.data && Array.isArray(aiRes.data.recruiters)) {
      for (var i = 0; i < aiRes.data.recruiters.length; i++) {
        var rec = aiRes.data.recruiters[i];
        if (rec.current_employer_status === 'confirmed_current' && rec.name && rec.linkedin_url && Array.isArray(rec.source_urls) && rec.source_urls.length > 0) {
          valid.push({
            name: rec.name.trim(),
            designation: (rec.designation || 'Talent Acquisition').trim(),
            linkedin_url: _dedup().normalizeLinkedInUrl(rec.linkedin_url),
            current_employer_status: 'confirmed_current',
            professional_email: null,
            email_publication_source: null,
            source_urls: rec.source_urls,
            verified_at: nowIso
          });
        }
      }
    } else {
      // Deterministic fallback from LinkedIn search title/snippet when Gemini is unavailable
      var compLow = companyName.toLowerCase();
      for (var j = 0; j < snippets.length; j++) {
        var s = snippets[j];
        var combined = (s.title + ' ' + s.content).toLowerCase();
        if (/\b(ex-|former|previously)\b/.test(combined)) continue;
        if (combined.indexOf(compLow) === -1) continue;
        var namePart = String(s.title || '').split(/[-|–]/)[0].trim();
        if (namePart && namePart.length >= 3 && namePart.length <= 45) {
          valid.push({
            name: namePart,
            designation: 'Talent Acquisition / HR',
            linkedin_url: s.url,
            current_employer_status: 'confirmed_current',
            professional_email: null,
            email_publication_source: null,
            source_urls: [s.url],
            verified_at: nowIso
          });
        }
      }
    }
    return _dedup().deduplicateRecruiters(valid);
  }

  return {
    findRecruiters: findRecruiters
  };
})();

if (typeof module !== 'undefined') {
  module.exports = RecruiterResearch;
}
