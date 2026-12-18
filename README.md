# RRB Scale II Quiz

A small quiz site you can host on GitHub Pages. Scores go to a private Google Sheet that only you can open.

- **One attempt per invite code.** You create a code for each friend. After they submit, the code is dead.
- **Answers are never in the repo.** The public files hold questions only. Answers live in your Google Sheet, and scoring happens there.
- **Timer is enforced on the server.** It keeps running if the page is closed or refreshed.
- **Easy to add tests.** One command builds a new test from a question file.

## How it fits together

```
Friend's browser  --->  GitHub Pages (index.html, tests/*.json: questions only)
        |
        +--- POST --->  Google Apps Script (Code.gs) ---> your Google Sheet
                         checks the code, grades the answers, saves the score
```

## One-time setup (about 15 minutes)

### 1. Create the Google Sheet
Create a new Google Sheet and add four tabs with exactly these names and header rows in row 1:

| Tab | Row 1 headers |
|---|---|
| `Invites` | code, testId, status, name, startedAt, note |
| `Tests` | testId, minutes |
| `Keys` | testId, qNo, answer, explanation |
| `Results` | timestamp, code, name, testId, score, total, percent, secondsTaken, late, answers |

### 2. Add the backend
1. In the sheet: **Extensions > Apps Script**.
2. Delete the sample code and paste the contents of `apps-script/Code.gs`. Save.
3. **Deploy > New deployment > Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and authorise when asked.
4. Copy the Web app URL (it ends in `/exec`) and paste it into `config.js` as `API_URL`.

### 3. Load the answer keys
Run the build tool for the tests you want (the four sample tests are already built). Then open `private/ALL-keys.tsv` and paste its whole content into the `Keys` tab starting at cell A2. Do the same with `private/ALL-tests.tsv` into the `Tests` tab starting at A2.

The `private/` folder is in `.gitignore`. **Never commit it**, because it holds the answers.

### 4. Create invite codes
Either type rows into the `Invites` tab by hand, for example `RAVI-7391`, `pk-1`, `new`, (blank), (blank), `Ravi`, or edit `TEST_ID` and `NAMES` in `createInvites()` inside Apps Script and run it once. It generates a random 8-character code per friend.

Send each friend the site link and their own code.

### 5. Publish on GitHub Pages
1. Create a GitHub repository and push this folder (the `private/` folder will be skipped).
2. **Settings > Pages**: source = your main branch, folder = `/ (root)`.
3. Your quiz is at `https://YOUR-USERNAME.github.io/REPO-NAME/`.

## Seeing results
Open the `Results` tab in your Google Sheet. Each row has the name, test, score, percentage, time taken and the answers. A `LATE` mark means the submission arrived after the time limit plus a 30-second grace. The `Invites` tab shows who has not started (`new`), who is in progress (`started`) and who has finished (`done`).

## Adding a new test
1. Write your questions in the same format as the files in `private/sources/` (keep your question files in `private/`, because they contain the answers):
   `LEVEL~Question~OptionA~OptionB~OptionC~OptionD~AnswerLetter~Explanation`
2. Build it:
   ```
   python3 tools/make_test.py private/sources/my-test.txt my-test-id "Test title" 40
   ```
   The last number is the time limit in minutes.
3. Commit and push the new `tests/` files.
4. Paste the refreshed `private/ALL-keys.tsv` and `private/ALL-tests.tsv` into the sheet (replace the old contents from A2).
5. Add invite codes for the new test id.

## Trying it on your computer first
```
node tools/dev_server.js
```
Open http://localhost:8080 and use `TEST1CODE`, `TEST2CODE` and so on (one per test, printed when the server starts). This uses an in-memory copy of the backend, so nothing is saved. `node tools/test_backend.js` runs the backend checks.

If you change `Code.gs`, redeploy it from Apps Script (**Deploy > Manage deployments > edit > New version**) so the same URL serves the new code.

## What this can and cannot stop
- It stops a code being used twice, including after a refresh or a different device. This is checked on the server.
- It does not prove who is taking the test. The name is typed in, and anyone holding a code can use it. Send codes privately.
- It cannot stop someone looking things up, or taking a screenshot of the questions. The questions are public files, but the answers are not.

## Revision notes (flashcards before the test)
If `notes/<testId>.json` exists, a person whose invite code points at that test first sees the notes as cards (Back / Got it / Next, swipe on mobile, "Mark all as read", "Start over"). The Start test button unlocks once every card is read, and the timer only starts then. Tests without a notes file go straight to the quiz.
- Write notes as text (see `notes-src/fa-2.txt`) and run `python3 tools/make_notes.py notes-src/fa-2.txt fa-2` to produce `notes/fa-2.json`.
- Notes are public files (anyone with the URL can read them). Answer keys stay private.
- Backend change: `apps-script/Code.gs` has a new read-only `info` action. Paste the new Code.gs into Apps Script and redeploy (Deploy > Manage deployments > edit > New version).
