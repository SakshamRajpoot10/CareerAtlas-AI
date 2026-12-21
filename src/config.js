/**
 * Central configuration, constants, and ScriptProperties accessors.
 * Compatible with both Google Apps Script V8 and Node.js.
 */
var Config = (function () {
  // Replace with your own Google Spreadsheet ID (the string between /d/ and /edit in the sheet URL)
  var SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID_HERE';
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
    BATCH_SIZE: 2,
    MAX_EXECUTION_MS: 210000, // 3.5 minutes (safe margin under 6-min Apps Script limit)
    GEMINI_MODEL: 'gemini-flash-lite-latest',
    GEMINI_RPD_LIMIT: 200,
    GEMINI_RPM_LIMIT: 10,
    TAVILY_MONTHLY_LIMIT: 1000, // Full 1,000 credits per key per month divided over 30 days
    TAVILY_DAYS_PER_MONTH: 30,
    URLFETCH_DAILY_LIMIT: 5000,
    DRIVE_FOLDER_NAME: 'Recruitment_Intelligence_Private_Data',
    AUTOMATION_ENABLED: 'true',
    NIGHT_WINDOW_ONLY: 'true', // Run automatically between 12:00 AM – 6:00 AM IST
    WINDOW_START_HOUR: 0,
    WINDOW_END_HOUR: 6,
    HTTP_TIMEOUT_MS: 12000,
    MAX_RESPONSE_BYTES: 500000
  };

  // Verified India MNCs, GCCs, IT Services, Consulting, Banking & Product Tech directory
  // (zero Tavily credits needed to discover; existing sheet rows are always skipped)
  var INDIA_ENTERPRISE_SEED = [
    // IT Services & Consulting
    { company_name: 'Capgemini', official_website: 'https://www.capgemini.com/in-en/', city: 'Mumbai', industry: 'IT Services and Consulting' },
    { company_name: 'Accenture', official_website: 'https://www.accenture.com/in-en', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'Tata Consultancy Services', official_website: 'https://www.tcs.com/', city: 'Mumbai', industry: 'IT Services and Consulting' },
    { company_name: 'Infosys', official_website: 'https://www.infosys.com/', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'Wipro', official_website: 'https://www.wipro.com/', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'Cognizant', official_website: 'https://www.cognizant.com/in/en', city: 'Chennai', industry: 'IT Services and Consulting' },
    { company_name: 'HCLTech', official_website: 'https://www.hcltech.com/', city: 'Noida', industry: 'IT Services and Consulting' },
    { company_name: 'Tech Mahindra', official_website: 'https://www.techmahindra.com/', city: 'Pune', industry: 'IT Services and Consulting' },
    { company_name: 'LTIMindtree', official_website: 'https://www.ltimindtree.com/', city: 'Mumbai', industry: 'IT Services and Consulting' },
    { company_name: 'Persistent Systems', official_website: 'https://www.persistent.com/', city: 'Pune', industry: 'IT Services and Consulting' },
    { company_name: 'Mphasis', official_website: 'https://www.mphasis.com/', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'Coforge', official_website: 'https://www.coforge.com/', city: 'Noida', industry: 'IT Services and Consulting' },
    { company_name: 'Birlasoft', official_website: 'https://www.birlasoft.com/', city: 'Pune', industry: 'IT Services and Consulting' },
    { company_name: 'KPIT Technologies', official_website: 'https://www.kpit.com/', city: 'Pune', industry: 'IT Services and Consulting' },
    { company_name: 'EPAM Systems', official_website: 'https://www.epam.com/', city: 'Hyderabad', industry: 'IT Services and Consulting' },
    { company_name: 'Publicis Sapient', official_website: 'https://www.publicissapient.com/', city: 'Gurugram', industry: 'IT Services and Consulting' },
    { company_name: 'Thoughtworks', official_website: 'https://www.thoughtworks.com/en-in', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'Hexaware Technologies', official_website: 'https://hexaware.com/', city: 'Mumbai', industry: 'IT Services and Consulting' },
    { company_name: 'Virtusa', official_website: 'https://www.virtusa.com/', city: 'Hyderabad', industry: 'IT Services and Consulting' },
    { company_name: 'Cyient', official_website: 'https://www.cyient.com/', city: 'Hyderabad', industry: 'IT Services and Consulting' },
    { company_name: 'Sonata Software', official_website: 'https://www.sonata-software.com/', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'Genpact', official_website: 'https://www.genpact.com/', city: 'Noida', industry: 'IT Services and Consulting' },
    { company_name: 'CGI', official_website: 'https://www.cgi.com/india/en', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'DXC Technology', official_website: 'https://dxc.com/', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'NTT DATA', official_website: 'https://www.nttdata.com/global/en/', city: 'Bengaluru', industry: 'IT Services and Consulting' },
    { company_name: 'Sopra Steria', official_website: 'https://www.soprasteria.in/', city: 'Noida', industry: 'IT Services and Consulting' },
    { company_name: 'Nagarro', official_website: 'https://www.nagarro.com/en', city: 'Gurugram', industry: 'IT Services and Consulting' },
    { company_name: 'GlobalLogic', official_website: 'https://www.globallogic.com/in/', city: 'Noida', industry: 'IT Services and Consulting' },
    { company_name: 'UST', official_website: 'https://www.ust.com/', city: 'Thiruvananthapuram', industry: 'IT Services and Consulting' },
    // Global Capability Centres (GCCs) & Banking/FinTech Tech
    { company_name: 'Goldman Sachs', official_website: 'https://www.goldmansachs.com/worldwide/india', city: 'Bengaluru', industry: 'Banking and Insurance Tech' },
    { company_name: 'JPMorgan Chase', official_website: 'https://careers.jpmorgan.com/', city: 'Bengaluru', industry: 'Banking and Insurance Tech' },
    { company_name: 'Morgan Stanley', official_website: 'https://www.morganstanley.com/', city: 'Mumbai', industry: 'Banking and Insurance Tech' },
    { company_name: 'Barclays', official_website: 'https://home.barclays/', city: 'Pune', industry: 'Banking and Insurance Tech' },
    { company_name: 'Fidelity Investments', official_website: 'https://india.fidelity.com/', city: 'Bengaluru', industry: 'Banking and Insurance Tech' },
    { company_name: 'Wells Fargo', official_website: 'https://www.wellsfargo.com/', city: 'Bengaluru', industry: 'Banking and Insurance Tech' },
    { company_name: 'Deutsche Bank', official_website: 'https://www.db.com/', city: 'Pune', industry: 'Banking and Insurance Tech' },
    { company_name: 'Citibank', official_website: 'https://www.citigroup.com/', city: 'Pune', industry: 'Banking and Insurance Tech' },
    { company_name: 'Walmart Global Tech', official_website: 'https://tech.walmart.com/', city: 'Bengaluru', industry: 'Global Capability Centre' },
    { company_name: 'Target India', official_website: 'https://india.target.com/', city: 'Bengaluru', industry: 'Global Capability Centre' },
    { company_name: 'Lowes India', official_website: 'https://www.lowes.co.in/', city: 'Bengaluru', industry: 'Global Capability Centre' },
    { company_name: 'Visa', official_website: 'https://www.visa.co.in/', city: 'Bengaluru', industry: 'Banking and Insurance Tech' },
    { company_name: 'Mastercard', official_website: 'https://www.mastercard.co.in/', city: 'Pune', industry: 'Banking and Insurance Tech' },
    { company_name: 'American Express', official_website: 'https://www.americanexpress.com/en-in/', city: 'Gurugram', industry: 'Banking and Insurance Tech' },
    { company_name: 'BNY Mellon', official_website: 'https://www.bny.com/', city: 'Pune', industry: 'Banking and Insurance Tech' },
    { company_name: 'UBS', official_website: 'https://www.ubs.com/in/en.html', city: 'Pune', industry: 'Banking and Insurance Tech' },
    { company_name: 'HSBC Technology India', official_website: 'https://www.hsbc.co.in/', city: 'Pune', industry: 'Banking and Insurance Tech' },
    { company_name: 'NatWest Group', official_website: 'https://www.natwestgroup.com/', city: 'Gurugram', industry: 'Global Capability Centre' },
    { company_name: 'Societe Generale GSC', official_website: 'https://www.societegenerale.com/', city: 'Bengaluru', industry: 'Global Capability Centre' },
    { company_name: 'Bosch Global Software Technologies', official_website: 'https://www.bosch-softwaretechnologies.com/en/', city: 'Bengaluru', industry: 'Global Capability Centre' },
    { company_name: 'Mercedes-Benz R&D India', official_website: 'https://www.mbrdi.co.in/', city: 'Bengaluru', industry: 'Global Capability Centre' },
    { company_name: 'Siemens Technology India', official_website: 'https://www.siemens.com/in/en.html', city: 'Bengaluru', industry: 'Global Capability Centre' },
    // Product MNCs & Cloud/Enterprise Giants
    { company_name: 'Microsoft', official_website: 'https://www.microsoft.com/en-in', city: 'Hyderabad', industry: 'Cloud Computing' },
    { company_name: 'Amazon', official_website: 'https://www.amazon.jobs/en/locations/india', city: 'Bengaluru', industry: 'Cloud Computing' },
    { company_name: 'Google', official_website: 'https://careers.google.com/', city: 'Bengaluru', industry: 'Cloud Computing' },
    { company_name: 'Adobe', official_website: 'https://www.adobe.com/in/', city: 'Noida', industry: 'SaaS' },
    { company_name: 'Atlassian', official_website: 'https://www.atlassian.com/', city: 'Bengaluru', industry: 'SaaS' },
    { company_name: 'Intuit', official_website: 'https://www.intuit.com/in/', city: 'Bengaluru', industry: 'FinTech' },
    { company_name: 'ServiceNow', official_website: 'https://www.servicenow.com/', city: 'Hyderabad', industry: 'SaaS' },
    { company_name: 'SAP Labs India', official_website: 'https://www.sap.com/india/index.html', city: 'Bengaluru', industry: 'SaaS' },
    { company_name: 'Oracle', official_website: 'https://www.oracle.com/in/', city: 'Bengaluru', industry: 'Cloud Computing' },
    { company_name: 'Cisco', official_website: 'https://www.cisco.com/c/en_in/index.html', city: 'Bengaluru', industry: 'Cybersecurity' },
    { company_name: 'NVIDIA', official_website: 'https://www.nvidia.com/en-in/', city: 'Bengaluru', industry: 'Artificial Intelligence and Machine Learning' },
    { company_name: 'Qualcomm', official_website: 'https://www.qualcomm.com/company/locations/india', city: 'Hyderabad', industry: 'Global Capability Centre' },
    { company_name: 'Intel', official_website: 'https://www.intel.in/', city: 'Bengaluru', industry: 'Global Capability Centre' },
    { company_name: 'AMD', official_website: 'https://www.amd.com/en.html', city: 'Hyderabad', industry: 'Global Capability Centre' },
    { company_name: 'VMware by Broadcom', official_website: 'https://www.broadcom.com/', city: 'Bengaluru', industry: 'Cloud Computing' },
    { company_name: 'IBM', official_website: 'https://www.ibm.com/in-en', city: 'Bengaluru', industry: 'Cloud Computing' },
    { company_name: 'Dell Technologies', official_website: 'https://www.dell.com/en-in', city: 'Bengaluru', industry: 'Global Capability Centre' },
    { company_name: 'PayPal', official_website: 'https://www.paypal.com/in/home', city: 'Chennai', industry: 'FinTech' },
    { company_name: 'Uber', official_website: 'https://www.uber.com/in/en/', city: 'Bengaluru', industry: 'E-commerce' },
    { company_name: 'LinkedIn', official_website: 'https://careers.linkedin.com/', city: 'Bengaluru', industry: 'SaaS' },
    { company_name: 'Expedia Group', official_website: 'https://www.expediagroup.com/', city: 'Gurugram', industry: 'E-commerce' },
    { company_name: 'Booking Holdings', official_website: 'https://www.bookingholdings.com/', city: 'Bengaluru', industry: 'E-commerce' },
    { company_name: 'Twilio', official_website: 'https://www.twilio.com/', city: 'Bengaluru', industry: 'Developer Tools' },
    { company_name: 'Cloudflare', official_website: 'https://www.cloudflare.com/', city: 'Bengaluru', industry: 'Cybersecurity' },
    { company_name: 'Databricks', official_website: 'https://www.databricks.com/', city: 'Bengaluru', industry: 'Artificial Intelligence and Machine Learning' },
    { company_name: 'Confluent', official_website: 'https://www.confluent.io/', city: 'Bengaluru', industry: 'Developer Tools' },
    { company_name: 'Postman', official_website: 'https://www.postman.com/', city: 'Bengaluru', industry: 'Developer Tools' },
    { company_name: 'BrowserStack', official_website: 'https://www.browserstack.com/', city: 'Mumbai', industry: 'Developer Tools' },
    { company_name: 'Freshworks', official_website: 'https://www.freshworks.com/', city: 'Chennai', industry: 'SaaS' },
    { company_name: 'Zoho', official_website: 'https://www.zoho.com/', city: 'Chennai', industry: 'SaaS' },
    { company_name: 'Chargebee', official_website: 'https://www.chargebee.com/', city: 'Chennai', industry: 'SaaS' },
    { company_name: 'Flipkart', official_website: 'https://www.flipkartcareers.com/', city: 'Bengaluru', industry: 'E-commerce' },
    { company_name: 'Swiggy', official_website: 'https://careers.swiggy.com/', city: 'Bengaluru', industry: 'E-commerce' },
    { company_name: 'Meesho', official_website: 'https://www.meesho.io/', city: 'Bengaluru', industry: 'E-commerce' },
    { company_name: 'PhonePe', official_website: 'https://www.phonepe.com/', city: 'Bengaluru', industry: 'FinTech' },
    { company_name: 'Razorpay', official_website: 'https://razorpay.com/', city: 'Bengaluru', industry: 'FinTech' },
    { company_name: 'CRED', official_website: 'https://cred.club/', city: 'Bengaluru', industry: 'FinTech' },
    { company_name: 'Groww', official_website: 'https://groww.in/', city: 'Bengaluru', industry: 'FinTech' },
    { company_name: 'Zerodha', official_website: 'https://zerodha.com/', city: 'Bengaluru', industry: 'FinTech' }
  ];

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
    INDIA_ENTERPRISE_SEED: INDIA_ENTERPRISE_SEED,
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
