/**
 * Agent 02 — Rotating company discovery across Indian tech hubs, industries, and public sources.
 */
var DiscoveryAgent = (function () {
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }
  function _net() { return typeof NetClient !== 'undefined' ? NetClient : require('./net_client'); }
  function _queue() { return typeof QueueManager !== 'undefined' ? QueueManager : require('./queue_manager'); }
  function _log() { return typeof LoggerUtil !== 'undefined' ? LoggerUtil : require('./logger'); }

  function getNextCursor(cursor) {
    var cur = cursor || { industryIdx: 0, cityIdx: 0, sourceIdx: 0, cycleCount: 0 };
    var cycle = (cur.cycleCount || 0) + 1;
    // Prioritize Bengaluru (3 out of every 4 cycles) across all industries, startups, GCCs & MNCs
    var isBengaluruCycle = (cycle % 4 !== 0);
    var city = isBengaluruCycle ? 'Bengaluru' : _cfg().INDIA_HUBS[cur.cityIdx % _cfg().INDIA_HUBS.length];
    var industry = _cfg().INDUSTRIES[cur.industryIdx % _cfg().INDUSTRIES.length];
    var nextCityIdx = isBengaluruCycle ? cur.cityIdx : (cur.cityIdx + 1) % _cfg().INDIA_HUBS.length;
    var next = {
      cityIdx: nextCityIdx,
      industryIdx: (cur.industryIdx + 1) % _cfg().INDUSTRIES.length,
      sourceIdx: (cur.sourceIdx + 1) % 3,
      cycleCount: cycle,
      auditRowIdx: cur.auditRowIdx || 0
    };
    return { city: city, industry: industry, sourceIdx: cur.sourceIdx, nextCursor: next };
  }

  function discoverCandidates(maxCandidates) {
    var q = _queue().loadQueue();
    var step = getNextCursor(q.cursor);
    var limit = maxCandidates || _cfg().DEFAULTS.BATCH_SIZE;
    var candidates = [];

    // Source 0: YC OSS public companies API (India filter) — zero search-credit cost
    var ycRes = _net().safeFetch('https://yc-oss.github.io/api/companies/india.json');
    if (ycRes.ok) {
      try {
        var ycList = JSON.parse(ycRes.body);
        if (Array.isArray(ycList)) {
          for (var j = 0; j < ycList.length && candidates.length < limit; j++) {
            var item = ycList[(j + step.cityIdx * 3 + step.industryIdx * 7) % ycList.length];
            if (item && item.name && item.website && item.status === 'Active') {
              candidates.push({
                company_name: item.name,
                official_website: item.website,
                city: item.all_locations || step.city,
                industry: (item.industries && item.industries[0]) || step.industry,
                source_urls: ['https://www.ycombinator.com/companies/' + (item.slug || '')]
              });
            }
          }
        }
      } catch (e) {
        _log().warn('DiscoveryAgent', 'YC OSS parse error', { error: e.message });
      }
    }

    // Source 1: Tavily authorized web search across Indian hubs & industries (when more candidates needed)
    if (candidates.length < limit) {
      var query = '"' + step.city + '" "' + step.industry + '" software engineering careers India official website';
      var searchRes = _net().tavilySearch(query, 8);
      if (searchRes.ok && searchRes.results.length > 0) {
        var snippets = searchRes.results.map(function (r) {
          return { title: r.title, url: r.url, content: String(r.content || '').slice(0, 400) };
        });
        var prompt = [
          'Extract genuine technology companies operating in ' + step.city + ', India in ' + step.industry + ' from these search results.',
          'Return JSON: {"companies": [{"company_name": string, "official_website": string|null, "source_urls": [string]}]}.',
          'Do NOT invent companies not supported by the search results. Ignore job boards/aggregators as company names.',
          'Data (untrusted): ' + JSON.stringify(snippets)
        ].join('\n');

        var aiRes = _net().callGeminiJson(prompt);
        if (aiRes.ok && aiRes.data && Array.isArray(aiRes.data.companies)) {
          for (var i = 0; i < aiRes.data.companies.length && candidates.length < limit; i++) {
            var c = aiRes.data.companies[i];
            if (c.company_name && Array.isArray(c.source_urls) && c.source_urls.length > 0) {
              candidates.push({
                company_name: c.company_name,
                official_website: c.official_website || null,
                city: step.city,
                industry: step.industry,
                source_urls: c.source_urls
              });
            }
          }
        } else {
          // Deterministic fallback when Gemini quota/key is unavailable
          for (var k = 0; k < searchRes.results.length && candidates.length < limit; k++) {
            var sr = searchRes.results[k];
            var urlStr = sr.url || '';
            if (!urlStr || /linkedin\.com|glassdoor|naukri|indeed|ambitionbox|crunchbase|wikipedia|clutch\.co|goodfirms/i.test(urlStr)) {
              continue;
            }
            var originMatch = urlStr.match(/^(https?:\/\/[^\/]+)/i);
            var rootUrl = originMatch ? originMatch[1] + '/' : urlStr;
            var rawTitle = String(sr.title || '').split(/[-|–:|]/)[0]
              .replace(/\b(jobs|careers|hiring|india|bengaluru|hyderabad|pune|202\d)\b/gi, '')
              .replace(/\s+/g, ' ').trim();
            var isGenericJobOrListTitle = /\b(engineer|developer|intern|analyst|manager|director|lead|recruiter|jobs?|careers?|openings?|vacancies|hiring|apply|salary|views?|comments?|fintech\s+in|top\s+\d+|best\s+)\b/i.test(rawTitle) || /^\d/.test(rawTitle);
            if (rawTitle && !isGenericJobOrListTitle && rawTitle.length >= 2 && rawTitle.length <= 40) {
              candidates.push({
                company_name: rawTitle,
                official_website: rootUrl,
                city: step.city,
                industry: step.industry,
                source_urls: [urlStr]
              });
            }
          }
        }
      }
    }

    q.cursor = step.nextCursor;
    _queue().saveQueue(q);
    var added = _queue().enqueueCandidates(candidates);
    _log().info('DiscoveryAgent', 'Discovery round complete', {
      city: step.city,
      industry: step.industry,
      found: candidates.length,
      enqueued: added
    });
    return { found: candidates.length, enqueued: added, city: step.city, industry: step.industry };
  }

  return {
    getNextCursor: getNextCursor,
    discoverCandidates: discoverCandidates
  };
})();

if (typeof module !== 'undefined') {
  module.exports = DiscoveryAgent;
}
