/**
 * Agent 01 — Deterministic Master Orchestrator.
 * Coordinates discovery, verification, research, QA, and Sheets writing with locks, time limits, and checkpoints.
 */
var Orchestrator = (function () {
  function _cfg() { return typeof Config !== 'undefined' ? Config : require('./config'); }
  function _log() { return typeof LoggerUtil !== 'undefined' ? LoggerUtil : require('./logger'); }
  function _quota() { return typeof QuotaManager !== 'undefined' ? QuotaManager : require('./quota_manager'); }
  function _queue() { return typeof QueueManager !== 'undefined' ? QueueManager : require('./queue_manager'); }
  function _disc() { return typeof DiscoveryAgent !== 'undefined' ? DiscoveryAgent : require('./discovery'); }
  function _ver() { return typeof CompanyVerification !== 'undefined' ? CompanyVerification : require('./company_verification'); }
  function _car() { return typeof CareerResearch !== 'undefined' ? CareerResearch : require('./career_research'); }
  function _li() { return typeof LinkedInResearch !== 'undefined' ? LinkedInResearch : require('./linkedin_research'); }
  function _rec() { return typeof RecruiterResearch !== 'undefined' ? RecruiterResearch : require('./recruiter_research'); }
  function _em() { return typeof EmailResearch !== 'undefined' ? EmailResearch : require('./email_research'); }
  function _job() { return typeof JobResearch !== 'undefined' ? JobResearch : require('./job_research'); }
  function _qc() { return typeof QualityControl !== 'undefined' ? QualityControl : require('./quality_control'); }
  function _writer() { return typeof SheetsWriter !== 'undefined' ? SheetsWriter : require('./sheets_writer'); }

  function runWithLock(jobName, fn) {
    if (!_cfg().isAutomationEnabled()) {
      _log().info('Orchestrator', 'Automation is paused; skipping ' + jobName);
      return { ok: true, skipped: true, reason: 'AUTOMATION_PAUSED' };
    }
    var lock = typeof LockService !== 'undefined' ? LockService.getScriptLock() : null;
    if (lock && !lock.tryLock(5000)) {
      _log().warn('Orchestrator', 'Another execution holds the lock; skipping ' + jobName);
      return { ok: false, skipped: true, reason: 'LOCK_CONTENTION' };
    }
    var startMs = Date.now();
    try {
      var res = fn(startMs);
      _log().info('Orchestrator', 'Completed ' + jobName, { durationMs: Date.now() - startMs, result: res });
      return res;
    } catch (e) {
      _log().error('Orchestrator', 'Execution failed in ' + jobName, { error: e.message });
      return { ok: false, error: e.message };
    } finally {
      if (lock) lock.releaseLock();
    }
  }

  function _timeRemaining(startMs) {
    return _cfg().DEFAULTS.MAX_EXECUTION_MS - (Date.now() - startMs);
  }

  function runDiscoveryAndResearchCycle() {
    return runWithLock('DiscoveryAndResearchCycle', function (startMs) {
      var batchSize = _cfg().getIntProp('BATCH_SIZE', _cfg().DEFAULTS.BATCH_SIZE);
      var existing = _writer().readExistingCompanies();
      var discSummary = _disc().discoverCandidates(batchSize);

      var batch = _queue().getNextBatch(batchSize);
      var stats = { discovered: discSummary.found, enqueued: discSummary.enqueued, processed: 0, inserted: 0, duplicates: 0, rejected: 0, deferred: 0 };

      for (var i = 0; i < batch.length; i++) {
        if (_timeRemaining(startMs) < 30000) {
          stats.deferred += (batch.length - i);
          break;
        }
        if (!_quota().canConsume('urlfetch', 2)) {
          stats.deferred += (batch.length - i);
          break;
        }

        var task = batch[i];
        _queue().updateTaskState(task.id, _cfg().TASK_STATES.RESEARCHING);
        stats.processed++;

        try {
          var vRes = _ver().verifyCompany(task);
          if (!vRes.verified) {
            _queue().updateTaskState(task.id, _cfg().TASK_STATES.REJECTED, { error: vRes.reason });
            stats.rejected++;
            continue;
          }

          var carRes = _car().findCareerPortal(vRes.company_name, vRes.official_website, vRes.homepage_html);
          var liRes = _li().findCompanyLinkedIn(vRes.company_name, vRes.official_website, vRes.homepage_html);
          var recruiters = _rec().findRecruiters(vRes.company_name);
          var emails = _em().findRecruitmentEmails(vRes.company_name, vRes.official_website, carRes.html || vRes.homepage_html);
          var jobRes = _job().checkEntryLevelRoles(carRes.career_portal, carRes.html);

          var sourceUrls = [].concat(task.source_urls || [], vRes.india_presence.source_urls || []);
          if (carRes.source_url) sourceUrls.push(carRes.source_url);
          if (liRes.source_url) sourceUrls.push(liRes.source_url);

          var candidateRecord = {
            company_name: vRes.company_name,
            official_website: vRes.official_website,
            career_portal: carRes.career_portal,
            company_linkedin: liRes.company_linkedin,
            india_presence: vRes.india_presence,
            recruiters: recruiters,
            company_recruitment_emails: emails,
            hiring_evidence: jobRes.roles || [],
            source_urls: sourceUrls,
            verification_status: 'verified',
            verified_at: new Date().toISOString()
          };

          var qa = _qc().reviewCompanyRecord(candidateRecord, existing);
          if (!qa.approved) {
            _queue().updateTaskState(task.id, _cfg().TASK_STATES.REJECTED, { error: qa.reason });
            stats.rejected++;
            continue;
          }

          if (qa.action === 'UPDATE_EXISTING') {
            _queue().updateTaskState(task.id, _cfg().TASK_STATES.WRITTEN, { result: { duplicateOf: qa.existing.company_name } });
            stats.duplicates++;
            continue;
          }

          _writer().appendVerifiedCompany(qa.record);
          existing.push(qa.record);
          _queue().updateTaskState(task.id, _cfg().TASK_STATES.WRITTEN, { result: { inserted: true } });
          stats.inserted++;
        } catch (err) {
          _queue().updateTaskState(task.id, _cfg().TASK_STATES.RETRY_PENDING, { incrementAttempt: true, error: err.message });
        }
      }

      return { ok: true, stats: stats, quota: _quota().getUsageSummary() };
    });
  }

  return {
    runWithLock: runWithLock,
    runDiscoveryAndResearchCycle: runDiscoveryAndResearchCycle
  };
})();

if (typeof module !== 'undefined') {
  module.exports = Orchestrator;
}
