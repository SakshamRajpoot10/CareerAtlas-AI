const test = require('node:test');
const assert = require('node:assert/strict');
const EmailValidation = require('../src/email_validation');

test('validates syntax, rejects non-recruitment inboxes, and keeps deliverability unknown', () => {
  const badSyntax = EmailValidation.validateEmailRecord('not-an-email', { skipDns: true });
  assert.equal(badSyntax.valid, false);
  assert.equal(badSyntax.level, EmailValidation.LEVELS.INVALID);

  const support = EmailValidation.validateEmailRecord('support@company.in', { skipDns: true });
  assert.equal(support.valid, false);

  const official = EmailValidation.validateEmailRecord('careers@company.in', {
    skipDns: true,
    isOfficialPublished: true,
    sourceUrl: 'https://company.in/careers'
  });
  assert.equal(official.valid, true);
  assert.equal(official.level, EmailValidation.LEVELS.OFFICIALLY_PUBLISHED);
  assert.equal(official.deliverability, EmailValidation.LEVELS.UNKNOWN_DELIVERABILITY);

  const historical = EmailValidation.validateEmailRecord('hr@company.in', {
    skipDns: true,
    isHistorical: true
  });
  assert.equal(historical.level, EmailValidation.LEVELS.HISTORICAL_OUTDATED);
});
