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
  function show(id) { ['screen-start', 'screen-notes', 'screen-quiz', 'screen-result'].forEach(function (s) { $(s).hidden = s !== id; }); }
  function saveSession() { store(LS, { code: S.code, name: S.name, answers: S.answers, cur: S.cur }); }

  function begin() {
    var code = $('code').value.trim().toUpperCase(), name = $('name').value.trim();
    var msg = $('start-msg'); msg.textContent = '';
    if (!code) { msg.textContent = 'Please enter your invite code.'; return; }
    if (!name) { msg.textContent = 'Please enter your name.'; return; }
    $('btn-start').disabled = true;
    api({ action: 'info', code: code }).then(function (r) {
      if (!r.ok) { $('btn-start').disabled = false; msg.textContent = r.error || 'Something went wrong.'; return; }
      if (r.status !== 'new') { startWith(code, name, false); return; }   // already started: resume, no notes
      // Make sure the test file is actually published BEFORE anything is started on the server.
      fetch('tests/' + encodeURIComponent(r.testId) + '.json', { cache: 'no-store' }).then(function (t) {
        if (!t.ok) throw 0;
      }).then(function () { return loadNotes(code, name, r); }).catch(function () {
        $('btn-start').disabled = false;
        msg.textContent = 'The test file "' + r.testId + '" is not available on the site yet (nothing was started and your code is unchanged). Ask the organiser to publish it, then try again.';
      });
    });
  }
  function loadNotes(code, name, r) {
    return Promise.resolve().then(function () {
      fetch('notes/' + encodeURIComponent(r.testId) + '.json').then(function (x) { if (!x.ok) throw 0; return x.json(); })
        .then(function (n) {
          if (!n || !n.cards || !n.cards.length) throw 0;
          $('btn-start').disabled = false; openNotes(code, name, n);
        })
        .catch(function () { startWith(code, name, false); });             // no notes for this test
    });
  }

  /* ---------- revision notes (flashcards) ---------- */
  var N = { code: '', name: '', data: null, read: [], cur: 0 };
  function nkey() { return 'rrbquiz:notes:' + N.code; }
  function openNotes(code, name, data) {
    N.code = code; N.name = name; N.data = data;
    var sv = load(nkey());
    var ok = sv && Array.isArray(sv.read) && sv.read.length === data.cards.length;
    N.read = ok ? sv.read : data.cards.map(function () { return false; });
    N.cur = ok ? Math.min(sv.cur || 0, data.cards.length - 1) : 0;
    $('ntitle').textContent = data.title || 'Revision notes';
    show('screen-notes'); renderNote(); window.scrollTo(0, 0);
  }
  function renderNote() {
    var c = N.data.cards[N.cur], n = N.data.cards.length;
    var done = N.read.filter(Boolean).length;
    var h = (N.read[N.cur] ? '<span class="readmark">&#10003; Read</span>' : '') + (c.tag ? '<span class="tag">' + esc(c.tag) + '</span>' : '') + '<h2>' + esc(c.title) + '</h2><ul>';
    (c.points || []).forEach(function (p) { h += '<li>' + esc(p) + '</li>'; });
    h += '</ul>' + (c.tip ? '<div class="tip"><strong>Exam tip:</strong> ' + esc(c.tip) + '</div>' : '');
    $('ncard').innerHTML = h;
    $('ncount').textContent = 'Card ' + (N.cur + 1) + ' of ' + n + ' | ' + done + ' read';
    $('nbar').style.width = (done * 100 / n) + '%';
    $('n-prev').disabled = N.cur === 0; $('n-next').disabled = N.cur === n - 1;
    $('n-got').textContent = N.read[N.cur] ? 'Next card' : 'Got it';
    $('n-start').disabled = done < n;
    $('n-msg').textContent = done < n ? (n - done) + ' card(s) left to read.' : '';
    $('n-msg').style.color = 'var(--muted)';
    var p = $('npal'); p.innerHTML = '';
    N.data.cards.forEach(function (_, i) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = i + 1;
      b.className = (N.read[i] ? 'read ' : '') + (i === N.cur ? 'cur' : '');
      b.onclick = function () { N.cur = i; renderNote(); };
      p.appendChild(b);
    });
    store(nkey(), { read: N.read, cur: N.cur });
  }
  function noteGo(d) { var n = N.data.cards.length; var i = N.cur + d; if (i >= 0 && i < n) { N.cur = i; renderNote(); } }
  $('n-prev').onclick = function () { noteGo(-1); };
  $('n-next').onclick = function () { noteGo(1); };
  $('n-got').onclick = function () { N.read[N.cur] = true; if (N.cur < N.data.cards.length - 1) N.cur++; renderNote(); };
  $('n-all').onclick = function () { N.read = N.read.map(function () { return true; }); renderNote(); };
  $('n-reset').onclick = function () { N.read = N.read.map(function () { return false; }); N.cur = 0; renderNote(); };
  $('n-start').onclick = function () {
    $('n-start').disabled = true; $('n-msg').textContent = 'Starting...';
    startWith(N.code, N.name, false);
  };
  (function swipe() {
    var el = $('ncard'), x0 = null, y0 = null;
    el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) { N.read[N.cur] = true; noteGo(1); if (N.cur === N.data.cards.length - 1) renderNote(); } else noteGo(-1);
      }
    });
    document.addEventListener('keydown', function (e) {
      if ($('screen-notes').hidden) return;
      if (e.key === 'ArrowRight') noteGo(1); else if (e.key === 'ArrowLeft') noteGo(-1);
    });
  })();

  function startWith(code, name, resume) {
    var body = { action: 'start', code: code };
    if (!resume) body.name = name;
    api(body).then(function (r) {
      $('btn-start').disabled = false;
      if (!r.ok) { $('start-msg').textContent = r.error || 'Something went wrong.'; try { localStorage.removeItem(LS); } catch (e) {} if (!$('screen-notes').hidden) { $('n-msg').textContent = r.error || 'Something went wrong.'; $('n-msg').style.color = 'var(--bad)'; $('n-start').disabled = false; return; } show('screen-start'); return; }
      return fetch('tests/' + encodeURIComponent(r.testId) + '.json').then(function (x) { return x.json(); }).then(function (t) {
        S.code = code; S.name = r.name; S.test = t; S.endAt = Date.now() + r.remainingSec * 1000;
        var saved = load(LS);
        var ok = saved && saved.code === code && Array.isArray(saved.answers) && saved.answers.length === t.questions.length;
        S.answers = ok ? saved.answers : t.questions.map(function () { return -1; });
        S.cur = ok ? Math.min(saved.cur || 0, t.questions.length - 1) : 0;
        saveSession(); $('qtitle').textContent = t.title;
        show('screen-quiz'); renderQ(); renderPalette(); startTimer();
      });
    }).catch(function () { $('btn-start').disabled = false; $('start-msg').textContent = 'Could not load the test file. Refresh the page and try again; your code and timer are unchanged on the server, so you can resume.'; });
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
