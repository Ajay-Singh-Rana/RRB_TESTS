// Local test server: serves the site and emulates the Apps Script backend with in-memory sheets.
// Usage: node tools/dev_server.js [port]   -> prints invite codes for local testing.
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const port = Number(process.argv[2] || 8080);

function makeSheet(rows) {
  return {
    rows,
    getDataRange() { return { getValues: () => this.rows.map(r => r.slice()) }; },
    getRange(r, c) { const self = this; return { setValue(v) { self.rows[r - 1][c - 1] = v; } }; },
    appendRow(a) { this.rows.push(a); },
  };
}
function tsv(file) {
  const p = path.join(root, 'private', file);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map(l => l.split('\t')) : [];
}
function buildBackend() {
  const tabs = {
    Invites: makeSheet([['code', 'testId', 'status', 'name', 'startedAt', 'note']]),
    Tests: makeSheet([['testId', 'minutes']]),
    Keys: makeSheet([['testId', 'qNo', 'answer', 'explanation']]),
    Results: makeSheet([['timestamp', 'code', 'name', 'testId', 'score', 'total', 'percent', 'secondsTaken', 'late', 'answers']]),
  };
  fs.readdirSync(path.join(root, 'private')).forEach(f => {
    if (f.endsWith('.test-row.tsv')) tsv(f).forEach(r => tabs.Tests.rows.push([r[0], Number(r[1])]));
    if (f.endsWith('.keys.tsv')) tsv(f).forEach(r => tabs.Keys.rows.push([r[0], Number(r[1]), Number(r[2]), r[3] || '']));
  });
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => tabs[n] }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
    Date, Math, JSON, Number, String, Array, Error,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'apps-script', 'Code.gs'), 'utf8'), ctx);
  return { tabs, ctx };
}
module.exports = { buildBackend };

if (require.main === module) {
  const { tabs, ctx } = buildBackend();
  const ids = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'index.json'), 'utf8')).map(t => t.id);
  ids.forEach((t, i) => tabs.Invites.rows.push(['TEST' + (i + 1) + 'CODE', t, 'new', '', '', 'local']));
  console.log('Local invite codes: ' + ids.map((t, i) => 'TEST' + (i + 1) + 'CODE (' + t + ')').join(', '));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
  http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api') {
      let b = ''; req.on('data', d => b += d); req.on('end', () => {
        const out = ctx.doPost({ postData: { contents: b } });
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(out.s);
      }); return;
    }
    if (req.url === '/_results') { res.end(JSON.stringify(tabs.Results.rows)); return; }
    let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || f.includes('/private/') || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' }); res.end(fs.readFileSync(f));
  }).listen(port, () => console.log('http://localhost:' + port));
}
