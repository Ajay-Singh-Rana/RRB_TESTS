/**
 * RRB quiz backend (Google Apps Script, bound to a Google Sheet).
 *
 * Sheet tabs (create them with exactly these names and header rows):
 *   Invites : code | testId | status | name | startedAt | note
 *   Tests   : testId | minutes
 *   Keys    : testId | qNo | answer | explanation      (answer = 0 for A, 1 for B, 2 for C, 3 for D)
 *   Results : timestamp | code | name | testId | score | total | percent | secondsTaken | late | answers
 *
 * The answer key never leaves this script until a test has been submitted.
 */

var GRACE_SECONDS = 30;

function sheet_(name) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!s) throw new Error('Missing sheet tab: ' + name);
  return s;
}

function normCode_(c) { return String(c || '').trim().toUpperCase(); }

function findInvite_(code) {
  var rows = sheet_('Invites').getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (normCode_(rows[i][0]) === code) {
      return { row: i + 1, code: code, testId: String(rows[i][1]), status: String(rows[i][2] || 'new').toLowerCase(),
               name: String(rows[i][3] || ''), startedAt: Number(rows[i][4]) || 0 };
    }
  }
  return null;
}

function testMinutes_(testId) {
  var rows = sheet_('Tests').getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === testId) return Number(rows[i][1]) || 30;
  }
  throw new Error('Test "' + testId + '" is not set up in the Tests tab.');
}

function testKeys_(testId) {
  var rows = sheet_('Keys').getDataRange().getValues();
  var out = [];
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === testId) {
      out.push({ qNo: Number(rows[i][1]), answer: Number(rows[i][2]), explanation: String(rows[i][3] || '') });
    }
  }
  out.sort(function (a, b) { return a.qNo - b.qNo; });
  if (!out.length) throw new Error('No answer key found for test "' + testId + '".');
  return out;
}

function handle_(req) {
  var action = req.action;
  var code = normCode_(req.code);
  if (!code) return { ok: false, error: 'Please enter your invite code.' };
  var inv = findInvite_(code);
  if (!inv) return { ok: false, error: 'This invite code is not valid.' };
  var now = Date.now();

  if (action === 'info') {
    // Read-only: lets the page show revision notes before the timer starts. Changes nothing.
    if (inv.status === 'done') return { ok: false, error: 'This invite code has already been used. The test can be taken only once.' };
    return { ok: true, testId: inv.testId, status: inv.status };
  }

  if (action === 'start') {
    if (inv.status === 'done') return { ok: false, error: 'This invite code has already been used. The test can be taken only once.' };
    var minutes = testMinutes_(inv.testId);
    if (inv.status === 'new') {
      var name = String(req.name || '').trim().slice(0, 60);
      if (!name) return { ok: false, error: 'Please enter your name.' };
      var s = sheet_('Invites');
      s.getRange(inv.row, 3).setValue('started');
      s.getRange(inv.row, 4).setValue(name);
      s.getRange(inv.row, 5).setValue(now);
      inv.name = name; inv.startedAt = now; inv.status = 'started';
    }
    var remaining = Math.max(0, Math.round(minutes * 60 - (now - inv.startedAt) / 1000));
    return { ok: true, testId: inv.testId, name: inv.name, minutes: minutes, remainingSec: remaining, resumed: req.name === undefined };
  }

  if (action === 'submit') {
    if (inv.status === 'done') return { ok: false, error: 'This test was already submitted.' };
    if (inv.status !== 'started') return { ok: false, error: 'This test has not been started.' };
    var keys = testKeys_(inv.testId);
    var answers = req.answers;
    if (!Array.isArray(answers) || answers.length !== keys.length) return { ok: false, error: 'Malformed submission.' };
    var minutes2 = testMinutes_(inv.testId);
    var elapsed = Math.round((now - inv.startedAt) / 1000);
    var late = elapsed > minutes2 * 60 + GRACE_SECONDS;
    var score = 0, review = [], clean = [];
    for (var i = 0; i < keys.length; i++) {
      var a = answers[i];
      a = (a === null || a === undefined || a === '' ) ? -1 : Number(a);
      if (!(a >= 0 && a <= 3)) a = -1;
      clean.push(a);
      if (a === keys[i].answer) score++;
      review.push({ answer: keys[i].answer, explanation: keys[i].explanation });
    }
    var total = keys.length;
    var pct = Math.round(score * 1000 / total) / 10;
    sheet_('Results').appendRow([new Date(now), code, inv.name, inv.testId, score, total, pct, elapsed, late ? 'LATE' : '', clean.join(',')]);
    sheet_('Invites').getRange(inv.row, 3).setValue('done');
    return { ok: true, score: score, total: total, percent: pct, late: late, review: review, yourAnswers: clean };
  }
  return { ok: false, error: 'Unknown action.' };
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  var res;
  try {
    lock.waitLock(20000);
    res = handle_(JSON.parse(e.postData.contents));
  } catch (err) {
    res = { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('RRB quiz backend is running.');
}

/**
 * Run this from the Apps Script editor to create invite codes.
 * Edit TEST_ID and NAMES first. One code = one friend = one attempt.
 */
function createInvites() {
  var TEST_ID = 'pk-1';
  var NAMES = ['Friend 1', 'Friend 2'];
  var s = sheet_('Invites');
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  NAMES.forEach(function (n) {
    var code = '';
    for (var i = 0; i < 8; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
    s.appendRow([code, TEST_ID, 'new', '', '', n]);
  });
}
