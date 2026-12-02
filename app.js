const $ = id => document.getElementById(id);
const state = { records: [], visibleRecords: [], services: [], range: {} };
const fmt = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const pct = n => `${(n * 100).toFixed(2)}%`;
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const days = rows => [...new Set(rows.map(row => row.date))].sort();
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function daily(rows) {
  const map = new Map();
  for (const row of rows) {
    const value = map.get(row.date) || { date: row.date, requests: 0, errors: 0, cost_usd: 0 };
    value.requests += row.requests; value.errors += row.errors; value.cost_usd += row.cost_usd; map.set(row.date, value);
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}
function rate(rows) { const requests = sum(rows, 'requests'); return requests ? sum(rows, 'errors') / requests : 0; }
function deltaText(current, previous, inverse = false) {
  if (!previous) return 'N/A · no prior data';
  const change = (current - previous) / previous;
  if (!Number.isFinite(change)) return 'New this period';
  const improving = inverse ? change < 0 : change > 0;
  return `${change >= 0 ? '↑' : '↓'} ${Math.abs(change * 100).toFixed(1)}% ${improving ? 'up' : 'down'}`;
}
function spark(el, values, color) {
  if (!values.length) { el.innerHTML = ''; return; }
  const max = Math.max(...values, 1), min = Math.min(...values, 0), range = max - min || 1;
  const points = values.map((v, i) => `${i * 100 / Math.max(values.length - 1, 1)},${30 - ((v - min) / range) * 25}`).join(' ');
  el.innerHTML = `<svg viewBox="0 0 100 34" preserveAspectRatio="none"><polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function metric(rows, key, id, deltaId, color) {
  if (!rows.length) { $(id).textContent = 'N/A'; $(deltaId).textContent = 'No matching records'; $(deltaId).className = 'metric-accent muted-text'; return; }
  const series = daily(rows), end = series.length, recent = series.slice(Math.max(0, end - 7)), prior = series.slice(Math.max(0, end - 14), Math.max(0, end - 7));
  const current = sum(recent, key), previous = sum(prior, key);
  $(id).textContent = key === 'requests' ? fmt.format(current) : usd.format(current);
  $(deltaId).textContent = deltaText(current, previous);
  $(deltaId).className = `metric-accent ${color === '#7563e9' ? 'violet-text' : current >= previous ? 'bad' : ''}`;
  spark($(key === 'requests' ? 'requestsSpark' : 'costSpark'), series.slice(-14).map(item => item[key]), color);
}
function renderMetrics(rows) {
  metric(rows, 'requests', 'requestsValue', 'requestDelta', '#7563e9');
  if (!rows.length) { $('errorValue').textContent = 'N/A'; $('errorDelta').textContent = 'No matching records'; $('errorDelta').className = 'metric-accent muted-text'; spark($('errorsSpark'), [], '#e99b72'); }
  else {
    const series = daily(rows), recent = series.slice(-7), prior = series.slice(-14, -7), currentRate = rate(recent), previousRate = rate(prior);
    $('errorValue').textContent = pct(currentRate);
    $('errorDelta').textContent = prior.length ? `${currentRate <= previousRate ? '↓' : '↑'} ${Math.abs((currentRate - previousRate) * 100).toFixed(2)} pp ${currentRate <= previousRate ? 'better' : 'higher'}` : 'N/A · no prior data';
    $('errorDelta').className = `metric-accent ${currentRate <= previousRate ? '' : 'bad'}`;
    spark($('errorsSpark'), series.slice(-14).map(item => item.requests ? item.errors / item.requests : 0), '#e99b72');
  }
  metric(rows, 'cost_usd', 'costValue', 'costDelta', '#27a879');
}
function renderChart(rows) {
  const series = daily(rows), host = $('chart');
  if (!series.length) { host.innerHTML = '<div class="empty-state">No records match these filters.</div>'; return; }
  const W = 680, H = 180, L = 42, R = 12, T = 8, B = 23, iw = W - L - R, ih = H - T - B;
  const maxReq = Math.max(...series.map(x => x.requests), 1), maxRate = Math.max(...series.map(x => x.requests ? x.errors / x.requests : 0), .01);
  const x = i => L + (series.length === 1 ? iw / 2 : i * iw / (series.length - 1));
  const y1 = v => T + ih - v / maxReq * ih, y2 = v => T + ih - v / maxRate * ih;
  const line1 = series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y1(d.requests).toFixed(1)}`).join(' ');
  const line2 = series.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y2(d.requests ? d.errors / d.requests : 0).toFixed(1)}`).join(' ');
  const grid = [0,.33,.66,1].map(v => `<line class="chart-grid" x1="${L}" x2="${W-R}" y1="${T+v*ih}" y2="${T+v*ih}"/><text class="chart-label" x="${L-7}" y="${T+v*ih+3}" text-anchor="end">${fmt.compact(Math.round(maxReq*(1-v)))}</text>`).join('');
  const labels = [...new Set([0, Math.floor((series.length-1)/3), Math.floor(2*(series.length-1)/3), series.length-1])].map(i => `<text class="chart-label" x="${x(i)}" y="${H-3}" text-anchor="middle">${new Date(`${series[i].date}T00:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</text>`).join('');
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily requests and error rate line chart">${grid}<path d="${line1} L${x(series.length-1)},${T+ih} L${x(0)},${T+ih} Z" fill="#7969e6" opacity=".07"/><path d="${line1}" fill="none" stroke="#7969e6" stroke-width="2" stroke-linecap="round"/><path d="${line2}" fill="none" stroke="#e99b72" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="4 3"/>${labels}</svg>`;
}
function renderServices(rows) {
  const latest = days(rows).at(-1), latestRows = rows.filter(row => row.date === latest).sort((a,b) => (b.errors/b.requests)-(a.errors/a.requests));
  $('serviceSub').textContent = latest ? `Latest available · ${new Date(`${latest}T00:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric'})}` : 'No records match this selection';
  $('serviceCount').textContent = `${new Set(rows.map(row => row.service)).size} services`;
  $('serviceRows').innerHTML = latestRows.length ? latestRows.map(row => {
    const errorRate = row.errors / row.requests, cls = errorRate > .03 ? 'bad' : errorRate > .01 ? 'warn' : 'good';
    const latency = row.p95_ms == null ? '—' : `${fmt.format(row.p95_ms)} ms`;
    const width = row.p95_ms == null ? 0 : Math.min(100, row.p95_ms / 12);
    return `<div class="service-row"><span class="service-name">${row.service}</span><span class="service-cell ${cls}">${pct(errorRate)}</span><span class="service-cell latency-cell">${latency}${row.p95_ms == null ? '' : `<span class="latency-track"><i style="width:${width}%"></i></span>`}</span></div>`;
  }).join('') : `<div class="empty-state">${$('searchFilter').value.trim() ? 'Service not found. Try another search.' : 'No service data in this range.'}</div>`;
  $('healthService').textContent = $('serviceFilter').value || 'All services';
  $('healthStatus').textContent = latestRows.length ? (latestRows.length === state.services.length ? 'All services reporting' : 'Filtered service data') : 'No matching service data';
}
function renderInsight(rows) {
  const dates = days(rows), service = $('serviceFilter').value;
  if (!rows.length) {
    $('insightTitle').textContent = $('searchFilter').value.trim() ? 'Service not found' : 'No usage records in this view';
    $('insightDetail').textContent = 'Adjust the service, date range, or search to see a trend.';
    $('insightPeriod').textContent = ''; $('inspectSearch').style.display = 'none'; return;
  }
  const searchable = service ? [service] : [...new Set(rows.map(r => r.service))];
  let best = null;
  for (const name of searchable) {
    const serviceRows = rows.filter(row => row.service === name).sort((a,b)=>a.date.localeCompare(b.date));
    if (serviceRows.length < 14) continue;
    const split = serviceRows.length - 7, previous = rate(serviceRows.slice(split-7, split)), recent = rate(serviceRows.slice(split));
    const score = recent - previous;
    if (!best || score > best.score) best = { name, previous, recent, score };
  }
  if (!best || best.score <= .001) {
    $('insightTitle').textContent = best ? 'No recent increase in errors' : 'Not enough history for a trend';
    $('insightDetail').textContent = best ? 'No service has increased by more than 0.1 percentage points in the latest 7 days.' : 'Choose a range with at least 14 daily records to compare periods.';
    $('insightPeriod').textContent = 'LAST 14 DAYS'; $('inspectSearch').style.display = 'none'; return;
  }
  $('insightTitle').textContent = `${best.name} error rate is trending up`;
  $('insightDetail').textContent = `Weighted error rate rose from ${pct(best.previous)} to ${pct(best.recent)} across the latest 7 days.`;
  $('insightPeriod').textContent = dates.length ? `${dates.at(-7) || dates[0]} → ${dates.at(-1)}` : '';
  $('inspectSearch').style.display = '';
  $('inspectSearch').textContent = `View ${best.name} in service health ↘`;
  $('inspectSearch').onclick = async () => {
    $('serviceFilter').value = best.name;
    await refresh();
    $('services').classList.add('inspect-focus');
    $('services').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => $('services').classList.remove('inspect-focus'), 1800);
  };
}
function render(records) {
  state.visibleRecords = records;
  renderMetrics(records); renderChart(records); renderServices(records); renderInsight(records);
  const allDates = days(state.records);
  $('rangeLabel').textContent = allDates.length ? `${new Date(`${allDates[0]}T00:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric'})} — ${new Date(`${allDates.at(-1)}T00:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}` : 'No data';
  const service = $('serviceFilter').value, query = $('searchFilter').value.trim();
  const matchedServices = new Set(records.map(row => row.service)).size;
  $('selectionStatus').textContent = !records.length ? (query ? `No services found · “${query}”` : service ? `No ${service} records in this range` : 'No records in this date range') : service ? `Showing: ${service}` : query ? `${matchedServices} matching service${matchedServices === 1 ? '' : 's'} · “${query}”` : `Showing all ${state.services.length} services`;
}
async function refresh() {
  const params = new URLSearchParams();
  if ($('serviceFilter').value) params.set('service', $('serviceFilter').value);
  if ($('fromFilter').value) params.set('from', $('fromFilter').value);
  if ($('toFilter').value) params.set('to', $('toFilter').value);
  if ($('searchFilter').value) params.set('q', $('searchFilter').value.trim());
  try { const result = await fetch(`/api/usage?${params}`).then(r => r.json()); render(result.records); }
  catch { $('insightTitle').textContent = 'Could not load usage data'; $('insightDetail').textContent = 'Check the server connection and refresh.'; }
}
function exportReport() {
  const params = new URLSearchParams();
  if ($('serviceFilter').value) params.set('service', $('serviceFilter').value);
  if ($('fromFilter').value) params.set('from', $('fromFilter').value);
  if ($('toFilter').value) params.set('to', $('toFilter').value);
  if ($('searchFilter').value.trim()) params.set('q', $('searchFilter').value.trim());
  window.location.assign(`/api/report.xlsx?${params}`);
}
async function loadAnomalies() {
  const params = new URLSearchParams();
  if ($('anomalyService').value) params.set('service', $('anomalyService').value);
  const result = await fetch(`/api/anomalies?${params}`).then(response => response.json());
  renderAnomalies(result.records);
}
function renderAnomalies(records) {
  $('anomalyCount').textContent = `${records.length} flagged row${records.length === 1 ? '' : 's'}`;
  $('anomalyNavCount').textContent = records.length;
  if (!records.length) {
    $('anomalyTrend').innerHTML = '<div class="empty-state">No anomalies for this service. All checked records passed validation.</div>';
    $('anomalyRows').innerHTML = '<tr><td colspan="8" class="empty-cell">No anomaly records to show.</td></tr>';
    return;
  }
  const counts = new Map();
  for (const item of records) {
    const key = /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : 'Invalid date';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const series = [...counts.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  const max = Math.max(...series.map(item=>item[1]),1), width = 760, height = 96, gap = 6, barWidth = Math.max(8,(width-gap*(series.length-1))/series.length);
  const bars = series.map(([date,count],index)=>{const x=index*(barWidth+gap), h=count/max*56;return `<g><rect x="${x}" y="${65-h}" width="${barWidth}" height="${h}" rx="3" fill="#d99061"><title>${escapeHtml(date)}: ${count} flagged</title></rect>${series.length<9?`<text x="${x+barWidth/2}" y="84" text-anchor="middle">${escapeHtml(date)}</text>`:''}</g>`}).join('');
  $('anomalyTrend').innerHTML = `<div class="anomaly-trend-label">Flagged rows by date <span>${series.length} day${series.length===1?'':'s'} with issues</span></div><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Daily anomaly counts">${bars}</svg>`;
  $('anomalyRows').innerHTML = records.map(item=>{
    const row=item.record||{};
    return `<tr><td>${escapeHtml(item.date||'Invalid date')}</td><td>${escapeHtml(item.service)}</td><td><span class="issue-chip">${item.reasons.map(escapeHtml).join(' · ')}</span></td><td>${escapeHtml(row.region||'—')}</td><td>${Number.isFinite(Number(row.requests))?fmt.format(Number(row.requests)):'—'}</td><td>${Number.isFinite(Number(row.errors))?fmt.format(Number(row.errors)):'—'}</td><td>${row.p95_ms==null?'—':`${escapeHtml(row.p95_ms)} ms`}</td><td>${row.cost_usd==null?'—':`$${escapeHtml(row.cost_usd)}`}</td></tr>`;
  }).join('');
}
async function init() {
  const data = await fetch('/api/usage').then(r=>r.json());
  state.records=data.records; state.services=data.services; state.range=data.range;
  for (const service of state.services) { const option=document.createElement('option');option.value=service;option.textContent=service; $('serviceFilter').append(option); }
  for (const service of data.services) { const option=document.createElement('option');option.value=service;option.textContent=service; $('anomalyService').append(option); }
  $('fromFilter').value=data.range.from; $('toFilter').value=data.range.to;
  document.querySelector('.page-footer span:last-child').textContent=`${days(state.records).length} days · ${new Date(`${data.range.from}T00:00:00`).toLocaleDateString('en-US',{month:'short',day:'2-digit'})} – ${new Date(`${data.range.to}T00:00:00`).toLocaleDateString('en-US',{month:'short',day:'2-digit',year:'numeric'})}`;
  for (const id of ['serviceFilter','fromFilter','toFilter']) $(id).addEventListener('change',refresh);
  let timer; $('searchFilter').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(refresh,180)});
  $('resetBtn').addEventListener('click',()=>{$('serviceFilter').value='';$('fromFilter').value=data.range.from;$('toFilter').value=data.range.to;$('searchFilter').value='';refresh()});
  $('exportBtn').addEventListener('click',exportReport);
  $('anomalyService').addEventListener('change',loadAnomalies);
  const syncNav = () => document.querySelectorAll('.nav-item').forEach(link => link.classList.toggle('active', link.getAttribute('href') === (location.hash || '#overview')));
  window.addEventListener('hashchange',syncNav);
  document.querySelectorAll('.nav-item').forEach(link => link.addEventListener('click',()=>setTimeout(syncNav,0)));
  render(state.records); await loadAnomalies();
}
fmt.compact = n => n >= 1e6 ? `${(n/1e6).toFixed(1)}m` : n >= 1e3 ? `${(n/1e3).toFixed(0)}k` : String(n);
init();
