const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { analyzeUsage, validDate } = require('../src/data');
const { createWorkbook } = require('../src/xlsx');

test('keeps invalid source rows out of usage but explains them in anomalies', () => {
  const source = JSON.parse(fs.readFileSync(require.resolve('../data.json'), 'utf8'));
  const { records, anomalies } = analyzeUsage(source);
  assert.equal(source.length, 241);
  assert.equal(records.length, 239);
  assert.equal(records.filter(row => row.service === 'payments-api' && row.date === '2026-10-12').length, 1);
  assert.equal(records.some(row => row.service === 'search' && row.date === '2026-10-09'), false);
  assert.equal(records.filter(row => row.p95_ms === null).length, 2);
  assert.equal(records.filter(row => row.service === 'web-gateway' && row.date === '2026-10-19').length, 1);
  assert.equal(anomalies.length, 5);
  assert.ok(anomalies.some(item => item.reasons.includes('Negative cost')));
  assert.ok(anomalies.some(item => item.reasons.includes('Duplicate service and date row')));
  assert.ok(anomalies.some(item => item.reasons.includes('Missing p95 latency')));
  assert.deepEqual([...new Set(records.map(row => row.service))].sort(), ['auth-api','ledger','media-resize','notifications','payments-api','reports','search','web-gateway']);
});

test('validates calendar dates, not only date-shaped strings', () => {
  assert.equal(validDate('2026-10-01'), true);
  assert.equal(validDate('2026-02-30'), false);
  assert.equal(validDate('10/01/2026'), false);
  const { records, anomalies } = analyzeUsage([{ date:'2026-02-30',service:'search',requests:10,errors:1,cost_usd:3,p95_ms:20 }]);
  assert.equal(records.length, 0);
  assert.ok(anomalies[0].reasons.includes('Invalid date'));
});

test('exports a real workbook with readable date strings, service, and capitalized headers', () => {
  const source = JSON.parse(fs.readFileSync(require.resolve('../data.json'), 'utf8'));
  const { records } = analyzeUsage(source);
  const workbook = createWorkbook(records.slice(0, 2));
  assert.equal(workbook.subarray(0, 2).toString(), 'PK');
  const directory = workbook.toString('utf8');
  assert.ok(directory.includes('xl/worksheets/sheet1.xml'));
  const { inflateRawSync } = require('node:zlib');
  const name = Buffer.from('xl/worksheets/sheet1.xml');
  const namePosition = workbook.indexOf(name);
  const localHeader = namePosition - 30;
  const compressedSize = workbook.readUInt32LE(localHeader + 18);
  const xml = inflateRawSync(workbook.subarray(namePosition + name.length, namePosition + name.length + compressedSize)).toString();
  for (const header of ['Date','Service','Region','Requests','Errors','Error Rate','P95 Latency (ms)','Cost USD']) assert.ok(xml.includes(header));
  assert.ok(xml.includes('2026-10-01'));
  assert.ok(xml.includes('width="16"'));
});
