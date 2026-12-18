# Update 3: notes/flashcards feature + 2 new tests (en-2, fa-3)
1. Copy everything EXCEPT `private/` into your repo (overwrite): index.html, quiz.js, style.css, README.md, apps-script/, tools/, tests/, notes/, notes-src/. Commit and push.
2. Apps Script: replace the code with `apps-script/Code.gs` and redeploy as a NEW VERSION of the same deployment (so the URL in config.js stays the same). Without this step the notes screen will not appear.
3. Sheet: paste `private/NEW-keys.tsv` below the rows in Keys and `private/NEW-tests.tsv` below the rows in Tests.
4. To give a code notes: the notes file is named after the test id. The sample notes `notes/fa-2.json` belong to test fa-2, so any invite code for fa-2 shows them first. (fa-2 is the Dec 2026 Financial Awareness test.)
5. Never commit `private/`.
