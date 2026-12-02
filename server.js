const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { analyzeUsage, validDate } = require('./src/data');
const { createWorkbook } = require('./src/xlsx');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const { records: usage, anomalies } = analyzeUsage(JSON.parse(fs.readFileSync(path.join(ROOT, 'data.json'), 'utf8')));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/api/usage') {
    const records = usage.filter(row => {
      const service = url.searchParams.get('service');
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      const q = (url.searchParams.get('q') || '').toLowerCase();
      return (!service || row.service === service) && (!from || row.date >= from) && (!to || row.date <= to) && (!q || `${row.service} ${row.region}`.toLowerCase().includes(q));
    });
    res.writeHead(200, { 'content-type': types['.json'], 'cache-control': 'no-store' });
    res.end(JSON.stringify({ records, services: [...new Set(usage.map(row => row.service))].sort(), range: { from: usage[0]?.date, to: usage.at(-1)?.date } }));
    return;
  }
  if (url.pathname === '/api/anomalies') {
    const service = url.searchParams.get('service');
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const records = anomalies.filter(item => (!service || item.service === service) && (!validDate(item.date) || ((!from || item.date >= from) && (!to || item.date <= to))));
    res.writeHead(200, { 'content-type': types['.json'], 'cache-control': 'no-store' });
    res.end(JSON.stringify({ records, total: records.length, services: [...new Set(anomalies.map(item => item.service))].sort() }));
    return;
  }
  if (url.pathname === '/api/report.xlsx') {
    const service = url.searchParams.get('service');
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    const q = (url.searchParams.get('q') || '').toLowerCase();
    const records = usage.filter(row => (!service || row.service === service) && (!from || row.date >= from) && (!to || row.date <= to) && (!q || `${row.service} ${row.region}`.toLowerCase().includes(q)));
    res.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': 'attachment; filename="service-usage-report.xlsx"' });
    res.end(createWorkbook(records));
    return;
  }
  const requested = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = path.resolve(ROOT, `.${decodeURIComponent(requested)}`);
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(file, (err, content) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(content);
  });
});

if (require.main === module) server.listen(PORT, () => console.log(`Service Usage dashboard ready at http://localhost:${PORT}`));

module.exports = server;
