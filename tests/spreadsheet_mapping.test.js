const test = require('node:test');
const assert = require('node:assert/strict');
const Config = require('../src/config');
const SheetsWriter = require('../src/sheets_writer');

test('maps 7-column headers dynamically', () => {
  const map = SheetsWriter.buildHeaderMap(Config.REQUIRED_HEADERS);
  assert.equal(map['Serial number'], 0);
  assert.equal(map['Company name'], 1);
  assert.equal(map['HR LinkedIn profiles'], 5);
  assert.equal(map['Recruitment emails'], 6);
  assert.equal(Config.REQUIRED_HEADERS.length, 7);
});

test('formats website labels cleanly', () => {
  assert.equal(SheetsWriter.formatWebsiteLabel('https://www.godigit.com/'), 'godigit.com');
});
