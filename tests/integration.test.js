const test = require('node:test');
const assert = require('node:assert/strict');
const QualityControl = require('../src/quality_control');
const QueueManager = require('../src/queue_manager');
const DiscoveryAgent = require('../src/discovery');
const Config = require('../src/config');

test('QA gate rejects malformed AI output, unverified India presence, and former recruiters', () => {
  const malformed = QualityControl.validateAiStructuredOutput({ company_name: '' });
  assert.equal(malformed.valid, false);

  const noIndia = QualityControl.reviewCompanyRecord({
    company_name: 'US Only Corp',
    official_website: 'https://usonly.com',
    india_presence: { confirmed: false, locations: [], source_urls: [] },
    recruiters: [],
    company_recruitment_emails: []
  }, []);
  assert.equal(noIndia.approved, false);

  const valid = QualityControl.reviewCompanyRecord({
    company_name: 'Acme India Tech',
    official_website: 'https://acmeindia.in',
    career_portal: 'https://acmeindia.in/careers',
    company_linkedin: 'https://www.linkedin.com/company/acme-india/',
    india_presence: { confirmed: true, locations: ['Bengaluru'], source_urls: ['https://acmeindia.in'] },
    recruiters: [
      {
        name: 'Priya Nair',
        designation: 'Technical Recruiter',
        linkedin_url: 'https://in.linkedin.com/in/priya-nair-hr',
        current_employer_status: 'confirmed_current',
        source_urls: ['https://in.linkedin.com/in/priya-nair-hr']
      },
      {
        name: 'Ex Recruiter',
        designation: 'Former HR',
        linkedin_url: 'https://in.linkedin.com/in/ex-recruiter',
        current_employer_status: 'former',
        source_urls: ['https://in.linkedin.com/in/ex-recruiter']
      }
    ],
    company_recruitment_emails: ['careers@acmeindia.in', 'support@acmeindia.in']
  }, []);

  assert.equal(valid.approved, true);
  assert.equal(valid.action, 'INSERT_NEW');
  assert.equal(valid.record.recruiters.length, 1);
  assert.equal(valid.record.recruiters[0].name, 'Priya Nair');
  assert.deepEqual(valid.record.company_recruitment_emails, ['careers@acmeindia.in']);
});

test('Discovery cursor prioritizes Bengaluru and rotates industries/cities; queue handles retry dead-lettering', () => {
  const step1 = DiscoveryAgent.getNextCursor({ industryIdx: 0, cityIdx: 0, sourceIdx: 0, cycleCount: 0 });
  assert.equal(step1.city, 'Bengaluru');
  assert.equal(step1.nextCursor.industryIdx, 1);

  const step4 = DiscoveryAgent.getNextCursor({ industryIdx: 3, cityIdx: 0, sourceIdx: 0, cycleCount: 3 });
  assert.equal(step4.nextCursor.cityIdx, 1);

  QueueManager.enqueueCandidates([{ company_name: 'RetryTestCo', source_urls: ['https://example.com'] }]);
  const batch = QueueManager.getNextBatch(5);
  assert.equal(batch.length >= 1, true);
  const taskId = batch[0].id;
  QueueManager.updateTaskState(taskId, Config.TASK_STATES.RETRY_PENDING, { incrementAttempt: true, error: 'Timeout' });
  QueueManager.updateTaskState(taskId, Config.TASK_STATES.RETRY_PENDING, { incrementAttempt: true, error: 'Timeout' });
  QueueManager.updateTaskState(taskId, Config.TASK_STATES.RETRY_PENDING, { incrementAttempt: true, error: 'Timeout' });
  const q = QueueManager.loadQueue();
  assert.equal(q.deadLetter.some((t) => t.id === taskId), true);
});

test('Queue recovers stale RESEARCHING tasks and compacts finished entries', () => {
  QueueManager.enqueueCandidates([{ company_name: 'StaleTestCo', source_urls: ['https://example.com'] }]);
  const q = QueueManager.loadQueue();
  const staleTask = q.tasks.find((t) => t.company_name === 'StaleTestCo');
  assert.ok(staleTask);
  staleTask.state = Config.TASK_STATES.RESEARCHING;
  staleTask.updated_at = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  QueueManager.saveQueue(q);

  const recovered = QueueManager.recoverStaleTasks(15 * 60 * 1000);
  assert.equal(recovered >= 1, true);
  const qAfter = QueueManager.loadQueue();
  const recoveredTask = qAfter.tasks.find((t) => t.company_name === 'StaleTestCo');
  assert.equal(recoveredTask.state, Config.TASK_STATES.RETRY_PENDING);

  // Mark WRITTEN and compact
  QueueManager.updateTaskState(staleTask.id, Config.TASK_STATES.WRITTEN);
  const removed = QueueManager.compactQueue();
  assert.equal(removed >= 1, true);
  assert.equal(QueueManager.isSeen('StaleTestCo'), true);
});
