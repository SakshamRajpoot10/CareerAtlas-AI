const test = require('node:test');
const assert = require('node:assert/strict');
const QuotaManager = require('../src/quota_manager');
const LoggerUtil = require('../src/logger');

test('enforces quota limits and redacts secrets in logs', () => {
  QuotaManager.resetForTests();
  const r1 = QuotaManager.consume('hunter', 25);
  assert.equal(r1.ok, true);
  const r2 = QuotaManager.consume('hunter', 1);
  assert.equal(r2.ok, false);
  assert.equal(r2.reason, 'QUOTA_EXHAUSTED');

  const redacted = LoggerUtil.redact('key=AIzaSyDummySecretKey123456789012345 tvly-secret1234567890');
  assert.equal(redacted.includes('AIzaSy'), false);
  assert.equal(redacted.includes('tvly-secret'), false);
});

test('enforces daily Tavily budget pacing inside monthly quota', () => {
  QuotaManager.resetForTests();
  const summary = QuotaManager.getUsageSummary();
  const dailyLimit = summary.tavily_daily.limit;
  assert.equal(dailyLimit >= 10 && dailyLimit <= 35, true);

  for (let i = 0; i < dailyLimit; i++) {
    assert.equal(QuotaManager.consume('tavily', 1).ok, true);
  }
  const blocked = QuotaManager.consume('tavily', 1);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'DAILY_PACING_LIMIT');
  assert.equal(QuotaManager.canConsume('tavily', 1), false);
});
