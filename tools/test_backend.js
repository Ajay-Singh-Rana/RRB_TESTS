// Backend logic tests: node tools/test_backend.js
const assert = require('assert');
const { buildBackend } = require('./dev_server.js');
const { tabs, ctx } = buildBackend();
const call = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).s);
tabs.Invites.rows.push(['ABC123', 'pk-1', 'new', '', '', 'x'], ['XYZ789', 'pk-1', 'new', '', '', 'y']);
const n = tabs.Keys.rows.filter(r => r[0] === 'pk-1').length;
assert.strictEqual(n, 40);

// info is read-only
const inf = call({ action: 'info', code: 'abc123' });
assert.ok(inf.ok && inf.status === 'new' && inf.testId === 'pk-1');
assert.strictEqual(tabs.Invites.rows.find(x => x[0] === 'ABC123')[2], 'new');
assert.strictEqual(call({ action: 'info', code: 'nope' }).ok, false);
assert.strictEqual(call({ action: 'start', code: 'nope', name: 'A' }).ok, false);
assert.strictEqual(call({ action: 'start', code: 'abc123', name: '' }).ok, false);   // name required
let r = call({ action: 'start', code: ' abc123 ', name: 'Ravi' });                  // case/space insensitive
assert.ok(r.ok && r.testId === 'pk-1' && r.remainingSec > 2300);
r = call({ action: 'start', code: 'ABC123' });                                       // resume
assert.ok(r.ok && r.name === 'Ravi');
assert.strictEqual(call({ action: 'submit', code: 'XYZ789', answers: [] }).ok, false); // not started
assert.strictEqual(call({ action: 'submit', code: 'ABC123', answers: [0, 1] }).ok, false); // wrong length
// answer exactly the key for the first 25 questions, wrong for the rest
const keys = tabs.Keys.rows.filter(r => r[0] === 'pk-1').sort((a, b) => a[1] - b[1]);
const answers = keys.map((k, i) => i < 25 ? k[2] : (k[2] + 1) % 4);
answers[39] = null;                                                                  // unanswered
r = call({ action: 'submit', code: 'ABC123', answers });
assert.ok(r.ok && r.score === 25 && r.total === 40 && r.percent === 62.5, JSON.stringify(r));
assert.strictEqual(r.review.length, 40);
assert.strictEqual(call({ action: 'submit', code: 'ABC123', answers }).ok, false);   // double submit
assert.strictEqual(call({ action: 'start', code: 'ABC123', name: 'Ravi' }).ok, false); // retake blocked
assert.strictEqual(tabs.Results.rows.length, 2);
assert.strictEqual(JSON.stringify(tabs.Results.rows[1].slice(1, 5)), JSON.stringify(['ABC123', 'Ravi', 'pk-1', 25]));
// late submission is flagged
call({ action: 'start', code: 'XYZ789', name: 'Sita' });
tabs.Invites.rows.find(x => x[0] === 'XYZ789')[4] = Date.now() - 60 * 60 * 1000;
r = call({ action: 'submit', code: 'XYZ789', answers: keys.map(k => k[2]) });
assert.ok(r.ok && r.late && r.score === 40);
assert.strictEqual(tabs.Results.rows[2][8], 'LATE');
assert.strictEqual(call({ action: 'info', code: 'ABC123' }).ok, false);              // used code rejected at info
console.log('backend tests passed');
