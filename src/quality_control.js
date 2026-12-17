/**
 * Agent 11 — Quality assurance, URL/SSRF validation, formula injection defense, and AI JSON schema validation.
 */
var QualityControl = (function () {
  function _dedup() { return typeof Deduplication !== 'undefined' ? Deduplication : require('./deduplication'); }
  function _emailVal() { return typeof EmailValidation !== 'undefined' ? EmailValidation : require('./email_validation'); }

  var SOURCE_TIERS = {
    TIER_1: 1, // Official company website, official career portal, gov directory
    TIER_2: 2, // Public ATS API, public LinkedIn profile, industry association, VC/accelerator
    TIER_3: 3, // Established job portals, credible business directories, search results
    TIER_4: 4  // Unverified directories, old posts, unattributed lists
  };

  function isSafeExternalUrl(url) {
    if (!url || typeof url !== 'string') return false;
    var trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) return false;
    var hostMatch = trimmed.match(/^https?:\/\/([^\/:?#]+)/i);
    if (!hostMatch) return false;
    var host = hostMatch[1].toLowerCase();

    // Block localhost, loopback, link-local, RFC1918 private IPs, metadata endpoints
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0') return false;
    if (host === '169.254.169.254' || host.endsWith('.internal') || host.endsWith('.local')) return false;
    if (/^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    return true;
  }

  function sanitizeSpreadsheetCell(value) {
    if (value === null || value === undefined) return '';
    var s = String(value);
    // Neutralize formula injection (=, +, -, @, tab, CR)
    if (/^[=+\-@\t\r]/.test(s)) {
      return "'" + s;
    }
    return s;
  }

  function sanitizeUntrustedWebText(htmlOrText, maxLen) {
    if (!htmlOrText) return '';
    var text = String(htmlOrText)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    var limit = maxLen || 8000;
    return text.length > limit ? text.slice(0, limit) : text;
  }

  function validateAiStructuredOutput(payload) {
    var errors = [];
    if (!payload || typeof payload !== 'object') {
      return { valid: false, errors: ['Payload is not an object'] };
    }
    if (!payload.company_name || typeof payload.company_name !== 'string' || !payload.company_name.trim()) {
      errors.push('Missing or invalid company_name');
    }
    if (payload.official_website && !isSafeExternalUrl(payload.official_website)) {
      errors.push('Unsafe or invalid official_website URL');
    }
    if (payload.career_portal && !isSafeExternalUrl(payload.career_portal)) {
      errors.push('Unsafe or invalid career_portal URL');
    }
    if (payload.company_linkedin && !isSafeExternalUrl(payload.company_linkedin)) {
      errors.push('Unsafe or invalid company_linkedin URL');
    }
    if (!payload.india_presence || typeof payload.india_presence.confirmed !== 'boolean') {
      errors.push('Missing india_presence.confirmed boolean');
    }
    if (payload.india_presence && payload.india_presence.confirmed) {
      var srcs = payload.india_presence.source_urls || [];
      if (!Array.isArray(srcs) || srcs.length === 0) {
        errors.push('Confirmed India presence requires at least one source_url');
      }
    }
    if (payload.recruiters && !Array.isArray(payload.recruiters)) {
      errors.push('recruiters must be an array');
    } else if (Array.isArray(payload.recruiters)) {
      for (var i = 0; i < payload.recruiters.length; i++) {
        var r = payload.recruiters[i];
        if (!r.name || !r.linkedin_url || !isSafeExternalUrl(r.linkedin_url)) {
          errors.push('Recruiter at index ' + i + ' missing valid name or linkedin_url');
        }
        if (r.linkedin_url && r.linkedin_url.toLowerCase().indexOf('linkedin.com/in/') === -1) {
          errors.push('Recruiter at index ' + i + ' URL is not a LinkedIn /in/ profile');
        }
        if (!Array.isArray(r.source_urls) || r.source_urls.length === 0) {
          errors.push('Recruiter at index ' + i + ' missing source_urls evidence');
        }
      }
    }
    if (payload.company_recruitment_emails && !Array.isArray(payload.company_recruitment_emails)) {
      errors.push('company_recruitment_emails must be an array');
    }
    return { valid: errors.length === 0, errors: errors };
  }

  function reviewCompanyRecord(record, existingRecords) {
    var schemaCheck = validateAiStructuredOutput(record);
    if (!schemaCheck.valid) {
      return { approved: false, reason: 'SCHEMA_INVALID: ' + schemaCheck.errors.join('; ') };
    }
    if (!record.india_presence.confirmed) {
      return { approved: false, reason: 'INDIA_PRESENCE_UNCONFIRMED' };
    }
    if (!record.official_website) {
      return { approved: false, reason: 'MISSING_OFFICIAL_WEBSITE' };
    }

    var dup = _dedup().findDuplicateCompany(record, existingRecords || []);
    if (dup.isDuplicate) {
      return { approved: true, action: 'UPDATE_EXISTING', existing: dup.existing, matchType: dup.matchType };
    }

    // Filter recruiters: exclude confirmed former employees & unverified employer status
    var verifiedRecruiters = (record.recruiters || []).filter(function (r) {
      var st = String(r.current_employer_status || '').toLowerCase();
      return st === 'confirmed_current' || st === 'verified';
    });

    // Validate recruitment emails
    var validCompanyEmails = (record.company_recruitment_emails || []).filter(function (e) {
      return _emailVal().isSyntaxValid(e) && !_emailVal().isNonRecruitmentInbox(e);
    });

    var cleaned = Object.assign({}, record, {
      recruiters: _dedup().deduplicateRecruiters(verifiedRecruiters),
      company_recruitment_emails: _dedup().deduplicateEmails(validCompanyEmails)
    });

    return { approved: true, action: 'INSERT_NEW', record: cleaned };
  }

  return {
    SOURCE_TIERS: SOURCE_TIERS,
    isSafeExternalUrl: isSafeExternalUrl,
    sanitizeSpreadsheetCell: sanitizeSpreadsheetCell,
    sanitizeUntrustedWebText: sanitizeUntrustedWebText,
    validateAiStructuredOutput: validateAiStructuredOutput,
    reviewCompanyRecord: reviewCompanyRecord
  };
})();

if (typeof module !== 'undefined') {
  module.exports = QualityControl;
}
