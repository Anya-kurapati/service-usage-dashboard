const test = require('node:test');
const assert = require('node:assert/strict');
const server = require('../server');

function request(path) {
  return new Promise(resolve => {
    const response = { headers: {}, status: 0, writeHead(status, headers = {}) { this.status = status; this.headers = headers; }, end(body) { this.body = body; resolve(this); } };
    server.emit('request', { url: path, headers: { host: 'localhost' } }, response);
  });
}

test('usage API serves filtered records and service metadata', async () => {
  const response = await request('/api/usage?service=search&from=2026-10-29&to=2026-10-30');
  const payload = JSON.parse(response.body);
  assert.equal(response.status, 200);
  assert.equal(payload.records.length, 2);
  assert.ok(payload.records.every(row => row.service === 'search'));
  assert.equal(payload.services.length, 8);
});

test('anomaly API retains the negative source cost and its reason', async () => {
  const response = await request('/api/anomalies?service=search');
  const payload = JSON.parse(response.body);
  assert.equal(response.status, 200);
  const negative = payload.records.find(item => item.reasons.includes('Negative cost'));
  assert.equal(negative.record.cost_usd, -130.28);
});

test('report endpoint returns a downloadable xlsx for the selected service', async () => {
  const response = await request('/api/report.xlsx?service=search&from=2026-10-30');
  assert.equal(response.status, 200);
  assert.equal(response.headers['content-disposition'], 'attachment; filename="service-usage-report.xlsx"');
  assert.equal(response.body.subarray(0, 2).toString(), 'PK');
});

test('root route serves the renamed Service Usage page', async () => {
  const response = await request('/');
  assert.equal(response.status, 200);
  assert.match(response.body.toString(), /<title>Service Usage · Opsboard<\/title>/);
});
