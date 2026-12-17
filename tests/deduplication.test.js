const test = require('node:test');
const assert = require('node:assert/strict');
const Deduplication = require('../src/deduplication');

test('normalizes company names and domains', () => {
  assert.equal(Deduplication.normalizeCompanyName('Razorpay Software Private Limited'), 'razorpay');
  assert.equal(Deduplication.canonicalDomain('https://www.zomato.com/careers?ref=1'), 'zomato.com');
  assert.equal(Deduplication.extractLinkedInSlug('https://in.linkedin.com/company/zomato/'), 'zomato');
});

test('detects duplicate companies and preserves distinct subsidiaries', () => {
  const existing = [
    {
      company_name: 'Zomato',
      official_website: 'https://www.zomato.com/',
      company_linkedin: 'https://www.linkedin.com/company/zomato/'
    }
  ];

  const dup = Deduplication.findDuplicateCompany({
    company_name: 'Zomato Limited',
    official_website: 'https://zomato.com'
  }, existing);
  assert.equal(dup.isDuplicate, true);

  const subsidiary = Deduplication.findDuplicateCompany({
    company_name: 'Blinkit',
    official_website: 'https://blinkit.com/',
    company_linkedin: 'https://www.linkedin.com/company/letsblinkit/'
  }, existing);
  assert.equal(subsidiary.isDuplicate, false);
});

test('deduplicates HR profiles by normalized LinkedIn URL and emails case-insensitively', () => {
  const hrs = Deduplication.deduplicateRecruiters([
    { name: 'Asha', linkedin_url: 'https://in.linkedin.com/in/asha-hr/' },
    { name: 'Asha R', linkedin_url: 'https://www.linkedin.com/in/asha-hr?trk=123' }
  ]);
  assert.equal(hrs.length, 1);

  const emails = Deduplication.deduplicateEmails(['Careers@Acme.in', 'careers@acme.in']);
  assert.deepEqual(emails, ['careers@acme.in']);
});
