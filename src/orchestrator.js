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
    var maxMs = _cfg().getIntProp('MAX_EXECUTION_MS', _cfg().DEFAULTS.MAX_EXECUTION_MS);
    return maxMs - (Date.now() - startMs);
  }

  function runDiscoveryAndResearchCycle() {
    return runWithLock('DiscoveryAndResearchCycle', function (startMs) {
      // Self-heal tasks stuck in RESEARCHING from any previous timeout/crash & keep queue compact
      if (typeof _queue().recoverStaleTasks === 'function') {
        _queue().recoverStaleTasks();
      }
      if (typeof _queue().compactQueue === 'function') {
        _queue().compactQueue();
      }

      var batchSize = _cfg().getIntProp('BATCH_SIZE', _cfg().DEFAULTS.BATCH_SIZE);
      var existing = _writer().readExistingCompanies();
      var discSummary = _disc().discoverCandidates(batchSize, existing);

      var batch = _queue().getNextBatch(batchSize);
      var stats = {
        discovered: discSummary.found,
        enqueued: discSummary.enqueued,
        discoverySource: discSummary.source || 'unknown',
        processed: 0,
        inserted: 0,
        duplicates: 0,
        rejected: 0,
        retried: 0,
        deferred: 0
      };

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
            // If we have no hint website and search quota is temporarily exhausted, keep pending instead of rejecting
            if (vRes.reason === 'NO_VALID_WEBSITE' && !task.hint_website && !_quota().canConsume('tavily', 1)) {
              _queue().updateTaskState(task.id, _cfg().TASK_STATES.PENDING_RESEARCH, { error: 'Deferred: awaiting search quota for website lookup' });
              _log().info('Orchestrator', 'Company deferred awaiting search quota', { company: task.company_name });
              stats.deferred++;
              continue;
            }
            _queue().updateTaskState(task.id, _cfg().TASK_STATES.REJECTED, { error: vRes.reason });
            _log().info('Orchestrator', 'Company rejected during verification', { company: task.company_name, reason: vRes.reason });
            stats.rejected++;
            continue;
          }

          var carRes = _car().findCareerPortal(vRes.company_name, vRes.official_website, vRes.homepage_html);
          var liRes = _li().findCompanyLinkedIn(vRes.company_name, vRes.official_website, vRes.homepage_html);
          var recruiters = _rec().findRecruiters(vRes.company_name);
          var emails = _em().findRecruitmentEmails(vRes.company_name, vRes.official_website, carRes.html, vRes.homepage_html);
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
            _log().info('Orchestrator', 'Company rejected by QA', { company: task.company_name, reason: qa.reason });
            stats.rejected++;
            continue;
          }

          if (qa.action === 'UPDATE_EXISTING') {
            _queue().updateTaskState(task.id, _cfg().TASK_STATES.WRITTEN, { result: { duplicateOf: qa.existing.company_name } });
            stats.duplicates++;
            continue;
          }

          var writeRes = _writer().appendVerifiedCompany(qa.record);
          var serialNum = (writeRes && writeRes.serial) || '';
          if (typeof _writer().appendHrProfiles === 'function' && qa.record.recruiters && qa.record.recruiters.length > 0) {
            _writer().appendHrProfiles(serialNum, qa.record.company_name, qa.record.recruiters);
          }
          if (typeof _writer().appendEmployerEmails === 'function' && qa.record.company_recruitment_emails && qa.record.company_recruitment_emails.length > 0) {
            _writer().appendEmployerEmails(serialNum, qa.record.company_name, qa.record.company_recruitment_emails, qa.record.career_portal);
          }
          if (typeof _writer().appendIndiaRoles === 'function' && qa.record.hiring_evidence && qa.record.hiring_evidence.length > 0) {
            var loc = (qa.record.india_presence && qa.record.india_presence.locations && qa.record.india_presence.locations[0]) || 'India';
            _writer().appendIndiaRoles(serialNum, qa.record.company_name, qa.record.hiring_evidence, loc, qa.record.career_portal);
          }
          existing.push(qa.record);
          _queue().updateTaskState(task.id, _cfg().TASK_STATES.WRITTEN, { result: { inserted: true, serial: serialNum } });
          stats.inserted++;
        } catch (err) {
          _log().error('Orchestrator', 'Error processing company', { company: task.company_name, error: err.message });
          _queue().updateTaskState(task.id, _cfg().TASK_STATES.RETRY_PENDING, { incrementAttempt: true, error: err.message });
          stats.retried++;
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
