/**
 * Agent 08 — Multi-level email validation.
 * Distinguishes syntax, domain/MX, official publication, and deliverability without guessing or sending emails.
 */
var EmailValidation = (function () {
  var LEVELS = {
    SYNTAX_VALID: 'SYNTAX_VALID',
    DOMAIN_EXISTS: 'DOMAIN_EXISTS',
    MX_RECORD_AVAILABLE: 'MX_RECORD_AVAILABLE',
    OFFICIALLY_PUBLISHED: 'OFFICIALLY_PUBLISHED',
    PUBLIC_PROFESSIONAL_WITH_SOURCE: 'PUBLIC_PROFESSIONAL_WITH_SOURCE',
    INDEPENDENTLY_VERIFIED: 'INDEPENDENTLY_VERIFIED',
    UNKNOWN_DELIVERABILITY: 'UNKNOWN_DELIVERABILITY',
    HISTORICAL_OUTDATED: 'HISTORICAL_OUTDATED',
    INVALID: 'INVALID'
  };

  var REJECTED_PREFIXES = [
    'support@', 'help@', 'helpdesk@', 'info@', 'contact@', 'sales@',
    'marketing@', 'press@', 'media@', 'privacy@', 'legal@', 'compliance@',
    'grievance@', 'nodal@', 'investor@', 'investors@', 'ir@', 'abuse@',
    'security@', 'noreply@', 'no-reply@', 'donotreply@', 'admin@', 'billing@'
  ];

  var EMAIL_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

  function isSyntaxValid(email) {
    if (!email || typeof email !== 'string') return false;
    var trimmed = email.trim();
    if (trimmed.length > 254) return false;
    return EMAIL_REGEX.test(trimmed);
  }

  function isNonRecruitmentInbox(email) {
    if (!email) return true;
    var lower = String(email).trim().toLowerCase();
    for (var i = 0; i < REJECTED_PREFIXES.length; i++) {
      if (lower.indexOf(REJECTED_PREFIXES[i]) === 0) return true;
    }
    return false;
  }

  function checkMxViaDoh(domain) {
    if (typeof UrlFetchApp === 'undefined') {
      return { domainExists: true, hasMx: false, note: 'Offline/test environment' };
    }
    try {
      var url = 'https://dns.google/resolve?name=' + encodeURIComponent(domain) + '&type=MX';
      var resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: false });
      if (resp.getResponseCode() !== 200) {
        return { domainExists: false, hasMx: false, note: 'DNS lookup HTTP ' + resp.getResponseCode() };
      }
      var data = JSON.parse(resp.getContentText());
      var answers = data.Answer || [];
      var hasMx = answers.some(function (a) { return a.type === 15; });
      return {
        domainExists: data.Status === 0,
        hasMx: hasMx,
        note: hasMx ? 'MX records found via Google DoH' : 'No MX records found'
      };
    } catch (e) {
      return { domainExists: false, hasMx: false, note: 'DNS check error: ' + e.message };
    }
  }

  function validateEmailRecord(email, options) {
    var opts = options || {};
    var clean = String(email || '').trim().toLowerCase();

    if (!isSyntaxValid(clean)) {
      return { email: clean, valid: false, level: LEVELS.INVALID, deliverability: LEVELS.INVALID, reason: 'Invalid email syntax' };
    }
    if (isNonRecruitmentInbox(clean)) {
      return { email: clean, valid: false, level: LEVELS.INVALID, deliverability: LEVELS.INVALID, reason: 'Non-recruitment functional inbox' };
    }
    if (opts.isHistorical) {
      return { email: clean, valid: true, level: LEVELS.HISTORICAL_OUTDATED, deliverability: LEVELS.UNKNOWN_DELIVERABILITY, reason: 'Historical hiring post' };
    }

    var domain = clean.split('@')[1];
    var mxResult = opts.skipDns ? { domainExists: true, hasMx: true } : checkMxViaDoh(domain);

    if (!mxResult.domainExists) {
      return { email: clean, valid: false, level: LEVELS.INVALID, deliverability: LEVELS.INVALID, reason: 'Domain does not resolve' };
    }

    var level = LEVELS.SYNTAX_VALID;
    if (opts.isOfficialPublished && opts.sourceUrl) {
      level = LEVELS.OFFICIALLY_PUBLISHED;
    } else if (opts.isPublicProfessional && opts.sourceUrl) {
      level = LEVELS.PUBLIC_PROFESSIONAL_WITH_SOURCE;
    } else if (mxResult.hasMx) {
      level = LEVELS.MX_RECORD_AVAILABLE;
    } else {
      level = LEVELS.DOMAIN_EXISTS;
    }

    // Domain/MX never proves individual mailbox deliverability
    return {
      email: clean,
      valid: true,
      level: level,
      hasMx: !!mxResult.hasMx,
      deliverability: opts.independentlyVerified ? LEVELS.INDEPENDENTLY_VERIFIED : LEVELS.UNKNOWN_DELIVERABILITY,
      sourceUrl: opts.sourceUrl || null
    };
  }

  return {
    LEVELS: LEVELS,
    isSyntaxValid: isSyntaxValid,
    isNonRecruitmentInbox: isNonRecruitmentInbox,
    checkMxViaDoh: checkMxViaDoh,
    validateEmailRecord: validateEmailRecord
  };
})();

if (typeof module !== 'undefined') {
  module.exports = EmailValidation;
}
