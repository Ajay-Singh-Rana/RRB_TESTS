(function () {
  'use strict';
  var API = (window.QUIZ_CONFIG && window.QUIZ_CONFIG.API_URL) || '/api';
  var $ = function (id) { return document.getElementById(id); };
  var LS = 'rrbquiz:session';
  var S = { code: '', name: '', test: null, answers: [], cur: 0, endAt: 0, tick: null, submitting: false };

  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function esc(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

  function api(body) {
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'Could not reach the server. Check your connection and try again.' }; });
  }
  function show(id) { ['screen-start', 'screen-quiz', 'screen-result'].forEach(function (s) { $(s).hidden = s !== id; }); }
  function saveSession() { store(LS, { code: S.code, name: S.name, answers: S.answers, cur: S.cur }); }

  function begin() {
    var code = $('code').value.trim().toUpperCase(), name = $('name').value.trim();
    var msg = $('start-msg'); msg.textContent = '';
    if (!code) { msg.textContent = 'Please enter your invite code.'; return; }
    if (!name) { msg.textContent = 'Please enter your name.'; return; }
    $('btn-start').disabled = true;
    startWith(code, name, false);
  }

  function startWith(code, name, resume) {
    var body = { action: 'start', code: code };
    if (!resume) body.name = name;
    api(body).then(function (r) {
      $('btn-start').disabled = false;
      if (!r.ok) { $('start-msg').textContent = r.error || 'Something went wrong.'; try { localStorage.removeItem(LS); } catch (e) {} show('screen-start'); return; }
      return fetch('tests/' + encodeURIComponent(r.testId) + '.json').then(function (x) { return x.json(); }).then(function (t) {
        S.code = code; S.name = r.name; S.test = t; S.endAt = Date.now() + r.remainingSec * 1000;
        var saved = load(LS);
        var ok = saved && saved.code === code && Array.isArray(saved.answers) && saved.answers.length === t.questions.length;
        S.answers = ok ? saved.answers : t.questions.map(function () { return -1; });
        S.cur = ok ? Math.min(saved.cur || 0, t.questions.length - 1) : 0;
        saveSession(); $('qtitle').textContent = t.title;
        show('screen-quiz'); renderQ(); renderPalette(); startTimer();
      });
    }).catch(function () { $('btn-start').disabled = false; $('start-msg').textContent = 'Could not load the test.'; });
  }

  function renderQ() {
    var q = S.test.questions[S.cur];
    $('qprogress').textContent = 'Question ' + (S.cur + 1) + ' of ' + S.test.questions.length;
    $('qtext').textContent = q.q;
    var pre = $('qcode'); if (q.code) { pre.textContent = q.code; pre.hidden = false; } else { pre.hidden = true; }
    var box = $('qopts'); box.innerHTML = '';
    q.options.forEach(function (o, i) {
      var b = document.createElement('button'); b.type = 'button';
      b.className = 'opt' + (S.answers[S.cur] === i ? ' sel' : '');
      b.innerHTML = '<span class="k">' + 'ABCD'[i] + '</span><span>' + esc(o) + '</span>';
      b.onclick = function () { S.answers[S.cur] = i; saveSession(); renderQ(); renderPalette(); };
      box.appendChild(b);
    });
    $('btn-prev').disabled = S.cur === 0; $('btn-next').disabled = S.cur === S.test.questions.length - 1;
    var n = S.answers.filter(function (a) { return a >= 0; }).length;
    $('answered').textContent = n + ' of ' + S.answers.length + ' answered';
  }
  function renderPalette() {
    var p = $('palette'); p.innerHTML = '';
    S.test.questions.forEach(function (_, i) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = i + 1;
      b.className = (S.answers[i] >= 0 ? 'done ' : '') + (i === S.cur ? 'cur' : '');
      b.onclick = function () { S.cur = i; saveSession(); renderQ(); renderPalette(); };
      p.appendChild(b);
    });
  }
  function startTimer() {
    var t = $('timer'); t.hidden = false;
    clearInterval(S.tick);
    function upd() {
      var left = Math.max(0, Math.round((S.endAt - Date.now()) / 1000));
      var m = Math.floor(left / 60), s = left % 60;
      t.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
      t.className = 'timer' + (left <= 300 ? ' low' : '');
      if (left <= 0) { clearInterval(S.tick); submit(true); }
    }
    upd(); S.tick = setInterval(upd, 500);
  }

  function submit(auto) {
    if (S.submitting) return;
    var unanswered = S.answers.filter(function (a) { return a < 0; }).length;
    if (!auto && !confirm(unanswered ? 'You have ' + unanswered + ' unanswered question(s). Submit anyway? You cannot retake this test.' : 'Submit your test? You cannot retake it.')) return;
    S.submitting = true; $('btn-submit').disabled = true; $('btn-submit').textContent = 'Submitting...';
    api({ action: 'submit', code: S.code, answers: S.answers }).then(function (r) {
      S.submitting = false; $('btn-submit').disabled = false; $('btn-submit').textContent = 'Submit test';
      if (!r.ok) { alert(r.error || 'Submission failed. Please try again.'); return; }
      clearInterval(S.tick); $('timer').hidden = true;
      try { localStorage.removeItem(LS); } catch (e) {}
      showResult(r, auto);
    });
  }

  function showResult(r, auto) {
    show('screen-result');
    $('scorebox').textContent = r.score + ' / ' + r.total + '  (' + r.percent + '%)';
    $('result-note').textContent = (auto ? 'Time ran out, so your test was submitted automatically. ' : '') + (r.late ? 'Your submission arrived after the time limit and has been flagged. ' : '') + 'Your score has been recorded.';
    var box = $('review'); box.innerHTML = '';
    S.test.questions.forEach(function (q, i) {
      var mine = r.yourAnswers[i], right = r.review[i].answer;
      var div = document.createElement('div'); div.className = 'rev';
      var tag = mine < 0 ? '<span class="tag skip">Not answered</span>' : (mine === right ? '<span class="tag ok">Correct</span>' : '<span class="tag bad">Wrong</span>');
      var html = '<div><strong>Q' + (i + 1) + '.</strong> ' + esc(q.q) + ' ' + tag + '</div>';
      if (q.code) html += '<pre class="code">' + esc(q.code) + '</pre>';
      html += '<div class="opts">';
      q.options.forEach(function (o, k) {
        var cls = k === right ? 'opt right' : (k === mine ? 'opt wrong' : 'opt');
        html += '<div class="' + cls + '"><span class="k">' + 'ABCD'[k] + '</span><span>' + esc(o) + '</span></div>';
      });
      html += '</div>';
      if (r.review[i].explanation) html += '<p class="muted">' + esc(r.review[i].explanation) + '</p>';
      div.innerHTML = html; box.appendChild(div);
    });
    window.scrollTo(0, 0);
  }

  $('btn-start').onclick = begin;
  $('code').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('name').focus(); });
  $('name').addEventListener('keydown', function (e) { if (e.key === 'Enter') begin(); });
  $('btn-prev').onclick = function () { if (S.cur > 0) { S.cur--; saveSession(); renderQ(); renderPalette(); } };
  $('btn-next').onclick = function () { if (S.cur < S.test.questions.length - 1) { S.cur++; saveSession(); renderQ(); renderPalette(); } };
  $('btn-clear').onclick = function () { S.answers[S.cur] = -1; saveSession(); renderQ(); renderPalette(); };
  $('btn-submit').onclick = function () { submit(false); };

  var saved = load(LS);
  if (saved && saved.code) { $('code').value = saved.code; $('name').value = saved.name || ''; startWith(saved.code, saved.name, true); }
})();
