/**
 * Central configuration, constants, and ScriptProperties accessors.
 * Compatible with both Google Apps Script V8 and Node.js.
 */
var Config = (function () {
  var SPREADSHEET_ID = '1V-QTd0kmORa6i-UGBTS8lKi2muDznZ_cp39K6YafcOI';
  var PRIMARY_SHEET_NAME = 'Companies';
  var TIMEZONE = 'Asia/Kolkata';

  var STATUS_NOT_AVAILABLE = '';
  var STATUS_PENDING = '';

  var REQUIRED_HEADERS = [
    'Serial number',
    'Company name',
    'Official company website',
    'Official career portal',
    'Company LinkedIn profile',
    'HR LinkedIn profiles',
    'Recruitment emails'
  ];

  var TASK_STATES = {
    DISCOVERED: 'DISCOVERED',
    PENDING_RESEARCH: 'PENDING_RESEARCH',
    RESEARCHING: 'RESEARCHING',
    PENDING_VERIFICATION: 'PENDING_VERIFICATION',
    VERIFIED: 'VERIFIED',
    PARTIALLY_VERIFIED: 'PARTIALLY_VERIFIED',
    READY_TO_WRITE: 'READY_TO_WRITE',
    WRITTEN: 'WRITTEN',
    RETRY_PENDING: 'RETRY_PENDING',
    REJECTED: 'REJECTED'
  };

  var INDIA_HUBS = [
    'Bengaluru', 'Hyderabad', 'Pune', 'Gurugram', 'Noida', 'Greater Noida',
    'Delhi', 'Mumbai', 'Chennai', 'Ahmedabad', 'Gandhinagar', 'Jaipur',
    'Indore', 'Lucknow', 'Chandigarh', 'Mohali', 'Kochi', 'Thiruvananthapuram',
    'Coimbatore', 'Kolkata', 'Bhubaneswar', 'Nagpur', 'Surat', 'Agra'
  ];

  var INDUSTRIES = [
    'SaaS', 'Artificial Intelligence and Machine Learning', 'FinTech',
    'HealthTech', 'EdTech', 'E-commerce', 'Cybersecurity', 'Cloud Computing',
    'Robotics and Automation', 'Global Capability Centre', 'IT Services and Consulting',
    'Software Development Agency', 'Banking and Insurance Tech', 'Developer Tools'
  ];

  var TARGET_ROLES = [
    'Graduate Engineer Trainee', 'Associate Software Engineer', 'Junior Software Engineer',
    'Software Developer', 'Software Development Engineer', 'SDE-1', 'Java Developer',
    'Spring Boot Developer', 'Backend Developer', 'Full Stack Developer', 'Frontend Developer',
    'React Developer', 'Next.js Developer', 'Python Developer', 'SQL Developer',
    'Application Support Engineer', 'Technical Support Engineer', 'QA Engineer',
    'Software Testing Engineer', 'AI/ML Intern', 'Generative AI Developer',
    'Software Engineering Intern', 'Full Stack Development Intern', 'Cloud Engineer', 'DevOps Engineer'
  ];

  var DEFAULTS = {
    BATCH_SIZE: 3,
    MAX_EXECUTION_MS: 270000, // 4.5 minutes (safe margin under 6-min Apps Script limit)
    GEMINI_MODEL: 'gemini-flash-lite-latest',
    GEMINI_RPD_LIMIT: 200,
    GEMINI_RPM_LIMIT: 10,
    TAVILY_MONTHLY_LIMIT: 900, // safe margin under 1000 free credits/month
    URLFETCH_DAILY_LIMIT: 5000,
    DRIVE_FOLDER_NAME: 'Recruitment_Intelligence_Private_Data',
    AUTOMATION_ENABLED: 'true',
    HTTP_TIMEOUT_MS: 12000,
    MAX_RESPONSE_BYTES: 500000
  };

  function getScriptProperties() {
    if (typeof PropertiesService !== 'undefined') {
      return PropertiesService.getScriptProperties();
    }
    return null;
  }

  function getProp(key, fallback) {
    var props = getScriptProperties();
    if (props) {
      var val = props.getProperty(key);
      if (val !== null && val !== undefined && val !== '') {
        return val;
      }
    }
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return process.env[key];
    }
    return fallback !== undefined ? fallback : null;
  }

  function setProp(key, value) {
    var props = getScriptProperties();
    if (props) {
      props.setProperty(key, String(value));
    }
  }

  function getIntProp(key, fallback) {
    var raw = getProp(key, null);
    if (raw === null) return fallback;
    var n = parseInt(raw, 10);
    return isNaN(n) ? fallback : n;
  }

  function isAutomationEnabled() {
    return String(getProp('AUTOMATION_ENABLED', DEFAULTS.AUTOMATION_ENABLED)).toLowerCase() === 'true';
  }

  return {
    SPREADSHEET_ID: SPREADSHEET_ID,
    PRIMARY_SHEET_NAME: PRIMARY_SHEET_NAME,
    TIMEZONE: TIMEZONE,
    STATUS_NOT_AVAILABLE: STATUS_NOT_AVAILABLE,
    STATUS_PENDING: STATUS_PENDING,
    REQUIRED_HEADERS: REQUIRED_HEADERS,
    TASK_STATES: TASK_STATES,
    INDIA_HUBS: INDIA_HUBS,
    INDUSTRIES: INDUSTRIES,
    TARGET_ROLES: TARGET_ROLES,
    DEFAULTS: DEFAULTS,
    getProp: getProp,
    setProp: setProp,
    getIntProp: getIntProp,
    isAutomationEnabled: isAutomationEnabled
  };
})();

if (typeof module !== 'undefined') {
  module.exports = Config;
}
