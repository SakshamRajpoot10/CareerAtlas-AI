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

  function _dedup() { return typeof Deduplication !== 'undefined' ? Deduplication : require('./deduplication'); }

  function discoverCandidates(maxCandidates, existingCompanies) {
    var q = _queue().loadQueue();
    var step = getNextCursor(q.cursor);
    var limit = maxCandidates || _cfg().DEFAULTS.BATCH_SIZE;
    var candidates = [];

    // Build fast skip map of already-existing companies in sheet + queue
    var skipNames = {};
    var skipDomains = {};
    var existingList = existingCompanies || [];
    for (var ex = 0; ex < existingList.length; ex++) {
      var eName = _dedup().normalizeCompanyName(existingList[ex].company_name);
      var eDom = _dedup().canonicalDomain(existingList[ex].official_website);
      if (eName) skipNames[eName] = true;
      if (eDom) skipDomains[eDom] = true;
    }
    var seenKeys = q.seenKeys || {};
    for (var qt = 0; qt < q.tasks.length; qt++) {
      var qn = _dedup().normalizeCompanyName(q.tasks[qt].company_name);
      if (qn) skipNames[qn] = true;
    }

    function _isAlreadyKnown(name, website) {
      var raw = String(name || '').toLowerCase().trim();
      if (!raw || seenKeys[raw]) return true;
      var norm = _dedup().normalizeCompanyName(name);
      if (norm && skipNames[norm]) return true;
      var dom = _dedup().canonicalDomain(website);
      if (dom && skipDomains[dom]) return true;
      return false;
    }

    // Source 0A: Balanced rotation between India MNCs/GCCs/IT Services AND YC OSS Startups
    // Every cycle alternates so ALL types of companies (MNCs, GCCs, IT Services, Product, Startups) are added nightly!
    var seedList = _cfg().INDIA_ENTERPRISE_SEED || [];
    var seedIdx = (q.cursor && typeof q.cursor.seedIdx === 'number') ? q.cursor.seedIdx : 0;
    var prioritizeEnterprise = ((step.nextCursor.cycleCount || 0) % 2 === 1);

    function _pullFromEnterpriseSeed(maxNeed) {
      if (!seedList.length || maxNeed <= 0) return 0;
      var addedHere = 0;
      var scannedSeed = 0;
      while (addedHere < maxNeed && scannedSeed < seedList.length) {
        var sc = seedList[(seedIdx + scannedSeed) % seedList.length];
        scannedSeed++;
        if (sc && sc.company_name && sc.official_website && !_isAlreadyKnown(sc.company_name, sc.official_website)) {
          skipNames[_dedup().normalizeCompanyName(sc.company_name)] = true;
          candidates.push({
            company_name: sc.company_name,
            official_website: sc.official_website,
            city: sc.city || step.city,
            industry: sc.industry || step.industry,
            source_urls: [sc.official_website]
          });
          addedHere++;
        }
      }
      step.nextCursor.seedIdx = (seedIdx + scannedSeed) % seedList.length;
      return addedHere;
    }

    var enterpriseAdded = 0;
    if (prioritizeEnterprise && candidates.length < limit) {
      enterpriseAdded = _pullFromEnterpriseSeed(1);
    }

    // Source 0B: YC OSS public companies API — zero search-credit cost, cached weekly in Drive!
    var YC_CACHE_FILE = 'yc_india_cache.json';
    var ycList = [];
    var ycCache = null;
    if (typeof _queue().readDriveJson === 'function') {
      ycCache = _queue().readDriveJson(YC_CACHE_FILE, null);
    }
    var cacheFresh = ycCache && Array.isArray(ycCache.companies) && ycCache.companies.length > 0 &&
      ycCache.fetchedAt && (Date.now() - Date.parse(ycCache.fetchedAt)) < 7 * 24 * 3600 * 1000;

    if (cacheFresh) {
      ycList = ycCache.companies;
    } else {
      var ycRes = _net().safeFetch('https://yc-oss.github.io/api/companies/all.json', { maxBytes: 15000000 });
      if (!ycRes.ok) {
        _log().warn('DiscoveryAgent', 'YC OSS fetch failed', { status: ycRes.status, error: ycRes.error });
      } else {
        try {
          var fullList = JSON.parse(ycRes.body);
          if (Array.isArray(fullList)) {
            var indiaRegex = /\b(india|bengaluru|bangalore|hyderabad|pune|mumbai|delhi|noida|gurugram|gurgaon|chennai|ahmedabad|kolkata|kochi|jaipur)\b/i;
            for (var fi = 0; fi < fullList.length; fi++) {
              var fc = fullList[fi];
              if (!fc || !fc.name || !fc.website) continue;
              if (fc.status && String(fc.status).toLowerCase() !== 'active') continue;
              var locStr = String(fc.all_locations || '') + ' ' + (Array.isArray(fc.regions) ? fc.regions.join(' ') : '');
              if (indiaRegex.test(locStr)) {
                ycList.push({
                  name: fc.name,
                  website: fc.website,
                  all_locations: fc.all_locations || '',
                  industries: fc.industries || [],
                  slug: fc.slug || '',
                  status: 'Active'
                });
              }
            }
            if (ycList.length > 0 && typeof _queue().writeDriveJson === 'function') {
              _queue().writeDriveJson(YC_CACHE_FILE, { fetchedAt: new Date().toISOString(), count: ycList.length, companies: ycList });
            }
            _log().info('DiscoveryAgent', 'Refreshed YC OSS India cache', { totalParsed: fullList.length, indiaActive: ycList.length });
          }
        } catch (e) {
          _log().warn('DiscoveryAgent', 'YC OSS parse error', { error: e.message, bodyLen: String(ycRes.body || '').length });
        }
      }
    }

    var ycIdx = (q.cursor && typeof q.cursor.ycIdx === 'number') ? q.cursor.ycIdx : 0;
    if (ycList.length > 0) {
      var scanned = 0;
      while (candidates.length < limit && scanned < ycList.length) {
        var item = ycList[(ycIdx + scanned) % ycList.length];
        scanned++;
        if (item && item.name && item.website && !_isAlreadyKnown(item.name, item.website)) {
          skipNames[_dedup().normalizeCompanyName(item.name)] = true;
          candidates.push({
            company_name: item.name,
            official_website: item.website,
            city: item.all_locations || step.city,
            industry: (item.industries && item.industries[0]) || step.industry,
            source_urls: ['https://www.ycombinator.com/companies/' + (item.slug || '')]
          });
        }
      }
      step.nextCursor.ycIdx = (ycIdx + scanned) % ycList.length;
    }

    // Fill remaining slot from Enterprise seed (MNCs/GCCs/IT Services) before hitting Tavily/Gemini
    if (candidates.length < limit) {
      enterpriseAdded += _pullFromEnterpriseSeed(limit - candidates.length);
    }

    // Source 1: Tavily authorized web search across Indian hubs & industries (daily-paced)
    var sourceUsed = enterpriseAdded > 0 && candidates.length > enterpriseAdded ? 'enterprise+yc_oss'
      : (enterpriseAdded > 0 ? 'enterprise_seed' : (candidates.length > 0 ? 'yc_oss' : 'none'));
    if (candidates.length < limit) {
      var query = '"' + step.city + '" "' + step.industry + '" software engineering careers India official website';
      var searchRes = _net().tavilySearch(query, 8);
      if (searchRes.ok && searchRes.results.length > 0) {
        sourceUsed = candidates.length > 0 ? 'yc_oss+tavily' : 'tavily';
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
            if (c.company_name && Array.isArray(c.source_urls) && c.source_urls.length > 0 && !_isAlreadyKnown(c.company_name, c.official_website)) {
              skipNames[_dedup().normalizeCompanyName(c.company_name)] = true;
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
            if (rawTitle && !isGenericJobOrListTitle && rawTitle.length >= 2 && rawTitle.length <= 40 && !_isAlreadyKnown(rawTitle, rootUrl)) {
              skipNames[_dedup().normalizeCompanyName(rawTitle)] = true;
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

    // Source 2 (Zero-Tavily Fallback): Gemini with Google Search grounding
    // Keeps discovery running 24/7 even when Tavily monthly/daily budget is exhausted!
    if (candidates.length < limit && typeof _net().callGeminiWithSearch === 'function') {
      var avoidSample = Object.keys(skipNames).slice(-40).join(', ');
      var groundedPrompt = [
        'Using Google Search, find ' + (limit - candidates.length + 2) + ' real, active technology companies with engineering offices in ' + step.city + ', India in the "' + step.industry + '" sector that hire software engineers or interns.',
        avoidSample ? ('Avoid these already-listed companies: ' + avoidSample) : '',
        'Return ONLY valid JSON: {"companies": [{"company_name": string, "official_website": "https://...", "source_urls": ["https://..."]}]}.',
        'Every company must be real, currently active, and have an official website URL grounded in search results. Exclude job boards and aggregators.'
      ].filter(Boolean).join('\n');

      var gRes = _net().callGeminiWithSearch(groundedPrompt);
      if (gRes.ok && gRes.data && Array.isArray(gRes.data.companies)) {
        sourceUsed = sourceUsed === 'none' ? 'gemini_grounded' : (sourceUsed + '+gemini_grounded');
        var fallbackSources = (gRes.sources || []).map(function (s) { return s.url; }).slice(0, 3);
        for (var g = 0; g < gRes.data.companies.length && candidates.length < limit; g++) {
          var gc = gRes.data.companies[g];
          var gSrcs = (Array.isArray(gc.source_urls) && gc.source_urls.length > 0) ? gc.source_urls : fallbackSources;
          if (gc.company_name && gc.official_website && gSrcs.length > 0 && !_isAlreadyKnown(gc.company_name, gc.official_website)) {
            skipNames[_dedup().normalizeCompanyName(gc.company_name)] = true;
            candidates.push({
              company_name: String(gc.company_name).trim(),
              official_website: String(gc.official_website).trim(),
              city: step.city,
              industry: step.industry,
              source_urls: gSrcs
            });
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
      source: sourceUsed,
      found: candidates.length,
      enqueued: added
    });
    return { found: candidates.length, enqueued: added, city: step.city, industry: step.industry, source: sourceUsed };
  }

  return {
    getNextCursor: getNextCursor,
    discoverCandidates: discoverCandidates
  };
})();

if (typeof module !== 'undefined') {
  module.exports = DiscoveryAgent;
}
