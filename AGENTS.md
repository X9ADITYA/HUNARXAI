# SHARED CONTEXT: Proof Over Pedigree

This file is the single source of truth for all three builders and their AI tools.
If a prompt and this file disagree, stop and ask. Do not guess.

## 1. What we are building

A hiring platform where any Indian graduate proves job skill through real tasks, and an employer shortlists on that proof without seeing name, college, marks or photo.

Full flow:

1. **Learn**: short Hindi/English lessons and practice tasks.
2. **Test**: 3 levels of real work tasks. Two attempts, with new questions each time.
3. **Verify**: an AI viva. The student explains their own answer, then changes it for a new requirement and re-runs it.
4. **Apply**: only students who passed can apply.
5. **Blind report**: employer sees scores, work and a reason to shortlist.
6. **Invite**: employer shortlists, which sends an invite. The student has 72 hours to accept.
7. **Reveal**: identity is shared only after the student accepts.

MVP role: **Data Analyst** (SQL and Python). Web Developer and Teacher appear as "coming next" only.

## 2. Fixed tech stack

| Part | Technology | Hosting |
|---|---|---|
| Frontend | React + Vite PWA, TypeScript, React Router | Firebase Hosting (static build), changed from Vercel on 25 Dec 2026 |
| Backend | FastAPI, Python | Azure VM, changed from Railway on 25 Dec 2026 |
| Integrity service | FastAPI, Python, separate app | Azure VM, changed from Railway on 25 Dec 2026 |
| Database | PostgreSQL | Azure VM, changed from Railway on 25 Dec 2026 |
| Code running | Judge0, self-hosted | Own VPS |
| Viva | Realtime AI API, voice or text | Hosted API |
| Feedback and rubric | LLM API | Hosted API |
| Hindi | BHASHINI APIs | Hosted API |

The frontend is a browser-only app. It has no server code, so do not use Next.js, server components or API routes. Anything secret belongs in the backend.

Do not replace any of these. If one does not work, stop and report it.

## 3. Folders and owners

```text
/frontend     Vivek only      port 5173
/backend      Aditya only     port 8000
/integrity    Abhishek only      port 8100
/contracts    Abhishek only      openapi.yaml, internal.yaml, examples/
/demo         Abhishek only      demo candidates and end-to-end test
root files    Abhishek only
```

Rules for every AI tool:

1. Edit only the folder owned by the person giving the prompt.
2. If another folder needs a change, stop. Write a note with: file or endpoint, what is wrong, what is needed.
3. Never add, rename or remove an API field. Only Abhishek changes the contract, in its own pull request.
4. Frontend calls only backend. Only backend calls integrity. Only integrity calls Judge0, the AI APIs and BHASHINI. One exception: during a voice viva the browser connects to the Realtime AI API with a short-lived token from our backend.
5. Branch names start with the owner's name, for example `vivek/test-screen`. Never push to `main`.
6. No secrets in code. Use `.env`, and list the names in `.env.example`.
7. Use made-up data only.
8. Do not say something works unless you ran it. Report what you ran and what failed.

## 4. Product rules that must never break

1. **Identity is separate.** Name, email, phone, college, marks and profile photo exist only in the `identity` database schema. Everywhere else a person is a `candidateCode` such as `C-7K2M`.
2. **Hidden tests decide the score.** AI writes explanations and never changes a score.
3. **No automatic rejection for cheating.** Flags go to a human reviewer.
4. **Skill score and flags are separate.** A flag never lowers the score.
5. **Weak internet, a denied camera or one short tab switch must not send a student to review by itself.**
6. **Hidden tests, expected answers and seeds never reach the browser.**
7. **Server time is the real time.** The browser only displays it.
8. **A retry never saves twice.** Every write from the test screen has a `clientId` (UUID).

## 5. Scoring

| Part | Points | Decided by |
|---|---|---|
| Level 1: SQL basics, 3 short questions, 10 minutes | 20 | Hidden tests |
| Level 2: SQL on a messy business table, 20 minutes | 35 | Hidden tests |
| Level 3: Python data cleaning and summary, 20 minutes | 25 | Hidden tests |
| Viva: changed requirement, code re-run, 8 minutes in total | 20 | Hidden tests |

Pass mark is 60 out of 100. The explanation part of the viva gives no points. A weak explanation of good work becomes a flag for the reviewer.

Attempt status moves like this:

```text
in_progress -> viva -> scoring -> passed
                               -> failed
                               -> under_review -> passed or failed  (reviewer clears: use the score)
                                               -> rejected          (reviewer rejects, with a reason)
                                               -> retest            (this attempt is not counted)
```

## 6. API rules

- Base path is `/api`. JSON uses camelCase. Times are ISO 8601 in UTC.
- Send `Authorization: Bearer <token>` on everything except demo login.
- User types: `student`, `employer`, `reviewer`.
- Task text and feedback have both languages: `{ "en": "...", "hi": "..." }`.
- Every error looks like this:

```json
{ "error": { "code": "NOT_PASSED", "message": "Pass the test before applying." } }
```

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHENTICATED` | 401 | Missing or bad token |
| `FORBIDDEN` | 403 | Wrong user type or not the owner |
| `NOT_FOUND` | 404 | Does not exist |
| `VALIDATION` | 422 | Bad request body |
| `NO_ATTEMPTS_LEFT` | 409 | Two attempts already used |
| `WRONG_STATE` | 409 | Not allowed in the current status |
| `NOT_PASSED` | 409 | Apply before passing |
| `INVITE_EXPIRED` | 409 | 72 hours are over |
| `IDENTITY_LOCKED` | 403 | Student has not accepted |
| `RUNNER_BUSY` | 503 | Judge0 slow or down, try again |

## 7. Public API (frontend to backend)

### Login, learn and jobs

| Method and path | Request | Reply |
|---|---|---|
| POST `/api/auth/demo-login` | `{ userId }` | `{ token, user: { id, type, candidateCode } }` (`candidateCode` is null unless student) |
| GET `/api/roles` | | `[{ id, name, active, attemptsLeft }]` |
| GET `/api/lessons?roleId=` | | `[{ id, title, body, practice: { id, prompt, type, starterCode, dataset } }]` |
| POST `/api/practice/{id}/run` | `{ code }` | RunResult |
| GET `/api/jobs` | | `[{ id, title, company, roleId, canApply, applied }]` |
| POST `/api/jobs/{id}/apply` | `{ attemptId }` | `{ applicationId }` |

### Test

| Method and path | Request | Reply |
|---|---|---|
| POST `/api/attempts` | `{ roleId, lang, consent: true }` | Attempt |
| GET `/api/attempts/{id}` | | Attempt |
| PUT `/api/attempts/{id}/draft` | `{ questionId, value, revision }` | `{ revision }` |
| POST `/api/attempts/{id}/run` | `{ questionId, code }` | RunResult |
| POST `/api/attempts/{id}/levels/{n}/submit` | `{ clientId, answers }` | Attempt |
| POST `/api/attempts/{id}/events` | `{ events: [Event] }` | `{ accepted: [clientId] }` |
| POST `/api/attempts/{id}/events/{clientId}/snapshot` | multipart field `file`, JPEG, 100 KB maximum | `{ snapshotId }` |
| GET `/api/attempts/{id}/result` | | Result |

Attempt:

```json
{
  "id": "att_01",
  "roleId": "data-analyst",
  "number": 1,
  "attemptsLeft": 1,
  "status": "in_progress",
  "lang": "hi",
  "currentLevel": 2,
  "serverNow": "2027-01-05T09:00:00Z",
  "endsAt": "2027-01-05T09:20:00Z",
  "level": {
    "number": 2,
    "title": { "en": "Shop sales", "hi": "दुकान की बिक्री" },
    "instructions": { "en": "Use the sales table.", "hi": "बिक्री की तालिका का उपयोग करें।" },
    "dataset": {
      "tables": [
        { "name": "sales", "columns": ["id", "city", "amount"], "rows": [[1, "Nashik", 450]] }
      ]
    },
    "questions": [
      {
        "id": "q4",
        "type": "sql",
        "prompt": { "en": "Find total sales per city.", "hi": "हर शहर की कुल बिक्री निकालें।" },
        "starterCode": "SELECT ",
        "points": 15
      }
    ]
  },
  "answers": { "q4": { "value": "SELECT city FROM sales", "revision": 3 } }
}
```

`type` is `sql` or `python`. `level` is null and `currentLevel` is null when status is not `in_progress`. `endsAt` is the level end time, or the viva end time during `viva`. In submit, `answers` is `{ "q4": "code" }`.

RunResult (sample tests only, never hidden ones):

```json
{
  "status": "ok",
  "stdout": "Nashik|450",
  "stderr": "",
  "tests": [{ "name": "Sample 1", "passed": true }]
}
```

`status` is `ok`, `error` or `timeout`.

Event:

```json
{
  "clientId": "0f8f1c3e-1111-4222-8333-444455556666",
  "type": "tab_hidden",
  "at": "2027-01-05T09:03:10Z",
  "level": 2,
  "details": { "seconds": 14 }
}
```

| Event type | details |
|---|---|
| `tab_hidden` | `{ seconds }`, sent when the student returns |
| `paste_blocked` | `{ length }`, never the pasted text |
| `edit_burst` | `{ added, seconds }`, 150 or more characters added within 2 seconds |
| `camera_on`, `camera_off` | `{ reason }` |
| `no_face`, `multiple_faces` | `{ seconds }`, may have a snapshot |
| `offline` | `{ seconds }`, sent after the connection returns |

Result:

```json
{
  "attemptId": "att_01",
  "status": "passed",
  "total": 74,
  "passMark": 60,
  "breakdown": [{ "skill": "SQL basics", "score": 18, "max": 20 }],
  "feedback": [{ "questionId": "q4", "text": { "en": "You missed duplicate rows.", "hi": "आपसे दोहराई गई पंक्तियाँ छूट गईं।" } }],
  "attemptsLeft": 1
}
```

While status is `scoring` or `under_review`, `total` is null, and `breakdown` and `feedback` are empty.

### Viva

| Method and path | Request | Reply |
|---|---|---|
| GET `/api/attempts/{id}/viva` | | Viva |
| POST `/api/attempts/{id}/viva/answers` | `{ clientId, questionId, text, mode }` | Viva |
| POST `/api/attempts/{id}/viva/run` | `{ code }` | RunResult |
| POST `/api/attempts/{id}/viva/change` | `{ clientId, code }` | Attempt, now `scoring` |
| POST `/api/attempts/{id}/viva/realtime-token` | | `{ token, url, model, expiresAt }` |

```json
{
  "status": "questions",
  "endsAt": "2027-01-05T10:00:00Z",
  "questions": [
    { "id": "v1", "text": { "en": "Why did you remove row 7?", "hi": "आपने पंक्ति 7 क्यों हटाई?" }, "seconds": 75, "answered": false }
  ],
  "change": null
}
```

Viva `status` is `preparing`, `questions`, `change` or `done`. While `preparing`, `questions` is empty and `endsAt` is null, so ask again every 3 seconds. The 8 minutes start when the questions are first received.

`mode` is `text` or `voice`. For voice, `text` is the transcript. When all questions are answered, `status` becomes `change` and `change` becomes `{ "questionId", "instruction": {en, hi}, "startingCode", "type" }`. `startingCode` is the student's own submitted code.

### Student invites

| Method and path | Request | Reply |
|---|---|---|
| GET `/api/invites` | | `[{ id, jobTitle, company, status, sentAt, expiresAt }]` |
| POST `/api/invites/{id}/respond` | `{ decision }`, `accept` or `decline` | Invite |

Invite `status`: `pending`, `accepted`, `declined`, `expired`.

### Employer

| Method and path | Request | Reply |
|---|---|---|
| GET `/api/employer/jobs` | | `[{ id, title, applicants }]` |
| GET `/api/employer/jobs/{id}/candidates` | | `[BlindCard]` |
| GET `/api/employer/jobs/{id}/candidates/{candidateCode}` | | BlindReport |
| POST `/api/employer/jobs/{id}/invites` | `{ candidateCode }` | EmployerInvite |
| GET `/api/employer/jobs/{id}/invites` | | `[EmployerInvite]` |
| GET `/api/employer/invites/{id}/identity` | | `{ name, email, phone, college, marks }` |
| POST `/api/employer/invites/{id}/outcome` | `{ outcome, reason }`, `interviewed` or `not_interviewed` | EmployerInvite |
| GET `/api/employer/jobs/{id}/comparison` | | Comparison |

- **BlindCard**: `{ candidateCode, total, breakdown, integrity, reason, inviteStatus }`. `integrity` is `clear` or `reviewed`. `reason` is `{en, hi}`. `inviteStatus` is null before an invite.
- **BlindReport**: BlindCard plus `work: [{ questionId, prompt, code, score, max }]` and `viva: { changePassed, transcript: [{ question, answer }] }`.
- **EmployerInvite**: `{ id, jobId, candidateCode, status, sentAt, expiresAt, outcome, outcomeReason }`. `outcomeReason` is required for `not_interviewed`.
- **Comparison**: `{ label, formula, rows: [{ candidateCode, resumeRank, skillRank, status }] }`. `status` is `shortlisted`, `not_shortlisted` or `under_review`. `skillRank` is null unless the student passed. `label` is always "Simulated shortlist, not a hiring decision".

Only applicants with a `passed` attempt appear in the candidates list. The comparison shows all seeded demo candidates by code only.

### Reviewer

| Method and path | Request | Reply |
|---|---|---|
| GET `/api/reviews?status=pending` | | `[{ id, candidateCode, roleId, createdAt, flagCount, status }]` |
| GET `/api/reviews/{id}` | | ReviewDetail |
| GET `/api/reviews/{id}/snapshots/{snapshotId}` | | JPEG |
| POST `/api/reviews/{id}/decision` | `{ decision, reason }`, `clear`, `retest` or `reject` | ReviewDetail |

ReviewDetail: `{ id, candidateCode, status, flags: [Flag], events: [Event with snapshotId or null], work, viva, decisions: [{ decision, reason, reviewerId, at }] }`.

Flag:

```json
{
  "code": "GOOD_WORK_WEAK_EXPLANATION",
  "severity": "strong",
  "reason": { "en": "Level 3 scored full marks but the changed task failed.", "hi": "स्तर 3 में पूरे अंक मिले, लेकिन बदला हुआ कार्य असफल रहा।" },
  "evidence": { "level": 3, "at": "2027-01-05T09:55:00Z" }
}
```

`severity` is `strong`, `medium` or `weak`.

## 8. Internal API (backend to integrity)

Send header `X-Service-Key`. Backend stores every `private` object without reading it and sends it back when needed.

| Method and path | Request | Reply |
|---|---|---|
| POST `/integrity/tasks` | `{ roleId, seed, attemptNumber }` | `{ levels: [{ number, minutes, public, private }] }` |
| POST `/integrity/run` | `{ kind, questionId, private, code }`, `kind` is `level` or `change` | RunResult |
| POST `/integrity/practice-run` | `{ practiceId, code }` | RunResult |
| POST `/integrity/viva` | `{ levels, answers }` | `{ questions, change, private }` |
| POST `/integrity/realtime-token` | `{ attemptId, lang, questions }` | `{ token, url, model, expiresAt }` |
| POST `/integrity/evaluate` | EvaluateRequest | EvaluateReply |
| GET `/health` | | `{ status, judge0, ai }` |

- `public` is exactly the `level` object in Attempt.
- `levels` in `/integrity/viva` and EvaluateRequest is the full list returned by `/integrity/tasks`.
- **EvaluateRequest**: `{ levels, answers, viva: { private, answers: [{ questionId, text, mode }], changeCode }, events, timings: [{ level, startedAt, submittedAt }] }`
- **EvaluateReply**: `{ total, breakdown, questionScores: [{ questionId, score, max }], changePassed, feedback, reason, flags, needsReview }`

## 9. Demo candidates

| User | Profile | Expected story |
|---|---|---|
| `student-a` | Unranked college, strong work | Shortlisted |
| `student-b` | Well-known college, weak work | Not shortlisted |
| `student-c` | Suspicious evidence | Flagged, then human review |
| `student-d` | Honest work, bad network, camera off | Not sent to review |

Other users: `employer-1`, `reviewer-1`. Job: `job-1`, Junior Data Analyst.

Résumé baseline formula, shown openly on screen: college tier 50, marks 30, résumé keywords 20.

## 10. Definition of done for every prompt

1. The app starts with no errors.
2. Tests and type or lint checks were run, and the result is shown.
3. Only the owner's folder changed. Show `git diff --stat`.
4. The reply lists what works, what does not work and what was not tested.

## 11. Live code test (added 25 Dec 2026)

A camera and microphone check, then spoken micro-actions on a shown piece of code, with timers and up to 3 repeats. Computer only; no phone version. Route: `/student/live-test`, code in `/src/test-lab/`.

Current state: the server issues the test, checks each action and stores the log and recording (`/api/live-tests`, tables `app.live_tests`, files in `UPLOAD_DIR`). Where this conflicts with sections 1 to 10, ask Abhishek.

Login: Firebase (Google or email) at `/login`; the backend checks the Firebase token and issues its own (`POST /api/auth/firebase`). Demo login still works for seeded users. Without the `VITE_FIREBASE_*` settings the test signs in as `student-a`.

Voice help uses Gemini Live. The browser gets a one-use token from the backend, which asks integrity for it.

Note: the frontend is at the repository root, not in `/frontend`.

## 12. Job requirements and review

- Employers pick which badges a job needs (`/employer`); students apply only after earning them (`/student/jobs`). A live test is passed with 3 of 4 actions. Badges: see section 13.
- Six tests: Python, SQL and JavaScript, two levels each (`integrity/livetest.py`). Student SQL runs read-only in an in-memory database.
- After a test, `integrity/review.py` applies screen rules and asks Gemini to watch the recording. Flags are information for the admin and never hold a test back. A passed test gives its badge as soon as this check ends.
- Reviewers are the verified emails in `REVIEWER_EMAILS`, or the demo reviewer on a local setup.

## 13. Voice in the live test

- Instructions are Gemini recordings in `public/audio`. After changing a prompt in `integrity/livetest.py` or `src/test-lab/checks.json`, run `scripts/make_audio.py`; a test fails if one is missing. The browser's own speech voices and recognition are not used.
- Talking to the helper: Gemini Live, with fallback models in `integrity/live.py`. The free allowance is small, per model.
- The sentence read aloud before a test: Sarvam (`SARVAM_API_KEY`), or Gemini without it (`integrity/hearing.py`).
- After an answer the student gets at least 10 seconds or half the step, whichever is more. Step times are in `integrity/livetest.py`; they start after the instruction was heard.
- The helper may only explain what an instruction means. It never gets the code, its rules are in `integrity/live.py`, and the page cuts off answers that slip (`givesAway` in `src/test-lab/assistant.ts`). After changing the rules, ask it trick questions on every model in `MODELS`.
- Doubts are asked with a button (`startQuestion`, `sendQuestion`), not by listening all the time. The page sends the current instruction with each one; otherwise the helper explains an earlier step. The code is locked meanwhile.
- Hindi means Hinglish: English for every coding word (total, line, condition), never textbook Hindi. Recorded lines spell those words in Devanagari. The helper gets each instruction in both languages, so it uses the same words.
- The test screen must fit one window without scrolling (checked down to 1280 x 540).
- Steps only go forward: `api.progress` keeps the place if the page is redrawn, and the server closes a step once a later one has started.
- The question is only spoken. The page shows the kind of action (`demoFor` in `src/test-lab/StepVisuals.jsx`, never where the answer is) and `cue` from `integrity/livetest.py`, for a word that must be typed exactly. The question is written out only if its recording is missing.

## 14. Peer teaching test and admin panel (added 25 Dec 2026)

Full design: `contracts/peer-teaching.md`. Read it before touching any of this. Routes are in `contracts/openapi.yaml` and `contracts/internal.yaml`.

What it is: students in groups of four teach each other live on our own page. Round 1: student 1 teaches frontend to student 2 and learns backend from them, then each explains to the AI what they learned. Round 2: pairs swap and each teaches what they just learned to someone new. Two students left over play one round. An AI moderator asks a follow-up question about what was actually said, then marks the key points explained, with quotes. Sessions run every Sunday at 11:00, 16:00 and 19:00 IST; a reviewer can add more. A full session is about 46 minutes for four students and 23 for two, a quick one 7.

Decisions already made:

- Each browser records its own microphone, so the speaker is always known. The call between partners is peer to peer (WebRTC); recording goes on even if the call fails.
- The camera is optional. Video is stored for a reviewer to watch, never sent to an AI. Voice is uploaded first.
- Sarvam does the speech recognition, the moderator questions and the marking (`sarvam-105b`); Gemini is the backup for all three. Code computes the percents.
- Challenges come from a checked bank of 12. AI-written ones contained a mistake, so they need `PEER_AI_CHALLENGES=true`.
- The report never changes a test score, blocks an application or rejects anyone.
- `/admin` uses reviewer accounts and shows students by candidate code only, never by name.

Files and status (update this table when something lands):

| Part | Files | Status on 25 Dec, evening |
|---|---|---|
| AI moderator and marking | `integrity/peer.py`, `peer_bank.py`, `hearing.py`, routes in `main.py` | Built; 88 integrity tests pass |
| Student and reviewer pages, live call, voice recording | `src/peer/` | Built; worked with 4 students in a browser against a fake server |
| Video recording in the browser | `src/peer/` | Built; worked in a browser with fake cameras against a fake server |
| Server: sessions, groups, rounds, storage | `backend/app/peer.py`, `peer_plan.py`, `models.py`, migrations `0008` and `0009` | Built, with video storage; its tests pass |
| Admin panel | `backend/app/admin.py`, `src/admin/` | Built; tested in a browser with made-up data |
| Simulated full session | `demo/peer_simulation.py` | Passed with 4 students, real backend, AI off |

Not tested yet: the pages with the real server, real microphones, two computers on different networks, Hindi speech with Sarvam. Merge notes: `PEER_TEACHING_CHANGES.md`.

For other sessions working in this folder:

- In shared files (`backend/app/main.py`, `models.py`, `config.py`, `integrity/main.py`, `src/app/AppRoutes.jsx`, `src/hiring/`, `src/components/Sidebar.jsx`) make small edits and re-read the file first.
- Do not run `git stash`, `git checkout`, `git reset` or `git add -A`: this folder holds unfinished work from several sessions. Commit only your own files, by name.
- The live code test edits (`src/test-lab/`, `integrity/live.py`, `backend/app/live_test.py`) belong to another session and are not part of this feature.
- The peer tests use the databases `hunarx_peer_test`, `hunarx_admin_test` and `hunarx_peer_demo`, and ports 5190, 8200 and 8201.

## 15. Claude session 2: employer side (25 Dec 2026)

Two Claude sessions work on this project at the same time.

| | Works on | Folder | Branch |
|---|---|---|---|
| Session 1 | The live test: voice, device check, recording | `D:\HUNARXAI` | `abhishek/test-flow` |
| Session 2 | The employer side: jobs, badges, shortlisting, contact, resumes | `D:\HUNARXAI-session2` | `abhishek/employer-hiring`, started from `b1e17af` |

Session 2 does not edit `src/test-lab/`, `integrity/` or `backend/app/live_test.py`, except `integrity/review.py` for the Runware backup. Session 2 adds every change it makes to the log below.

### How it works

- **Badges** (`backend/app/badges.py`) are worked out from passed live tests and never stored. A skill badge is a skill and a level; its id is the test's id. Level 2 also counts as level 1. A count badge (`tests-2`) is for passing that many different tests. A new test in the catalog makes its own badge.
- **Job post**: role, company, type of work, location, pay, description, and at least one badge. "Suggest badges" uses the existing AI suggestion, or keywords if the AI is unreachable. The employer can change it. A closed job takes no new applications.
- **Shortlisting**: new, shortlisted, passed over, with a private note. The student sees neither.
- **Contact**: interview call, then the student accepts within 72 hours, then the employer sees name, email, phone, college and resume. Before that they see only the candidate code, badges, results and whether a resume exists.
- **Resume**: PDF, 2 MB at most, in `identity.resumes`. The student can replace or delete it. Each time an employer opens it, a row is added to `app.identity_views`.
- `app.jobs.tests` keeps its name but now holds badge ids. Jobs posted before this still work.

### Change log

| Date | Change | Files |
|---|---|---|
| 25 Dec 2026 | Badges by skill, level and number of tests | `backend/app/badges.py` (new), `backend/app/hiring.py` |
| 25 Dec 2026 | Job details, close and reopen, shortlist, notes, resume and contact details | `backend/app/hiring.py`, `models.py`, `identity_models.py`, `identity_vault.py`, `request_limits.py`, migration `20261225_0010` (new) |
| 25 Dec 2026 | API: new `/badges`, `/jobs/{id}/status`, `/jobs/{id}/applicants/{candidateCode}`, `/invites/{id}/resume`, `/profile`, `/profile/resume` under `/api/hiring`. In `/suggest` and `/jobs`, `tests` is now `badges` | `contracts/openapi.yaml` |
| 25 Dec 2026 | Employer and student screens | `src/hiring/EmployerPage.jsx`, `StudentJobs.jsx`, `common.jsx`, `Candidates.jsx` (new), `StudentProfile.jsx` (new) |
| 25 Dec 2026 | Tests for all of the above | `backend/tests/test_hiring.py` |
| 25 Dec 2026 | Runware backup for badge suggestions when Gemini gives nothing (`RUNWARE_API_KEY`); tried with a real key, about 2 seconds a call | `integrity/review.py`, `integrity/test_review.py`, `.env.example` |

Not done: editing a job after posting, email or SMS notices, and messages inside the app.

## 16. Online version

- Website: https://hunarx-96baa.web.app, Firebase project `hunarx-96baa` (the same one as the login). Build with `VITE_API_URL` set to the public backend address, then `firebase deploy --only hosting`.
- Servers: `deploy/backend.Dockerfile` and `deploy/integrity.Dockerfile`, built from the repository root. The backend needs a permanent disk at `/data` for recordings. CI builds and starts both.
- Never set `LOCAL_RUNNER=true` online. `DEMO_LOGIN` decides who may use the demo login; never include `reviewer`, who can watch recordings.
- Azure: `deploy/azure/README.md` has the steps (one VM with Docker Compose and Caddy). 
- Status on 25 Dec 2026: website and servers are online (API: https://hunarx-9329.eastasia.cloudapp.azure.com). Judge0 is not installed. Google login and a live test are not yet tried online.

## 17. Tests page, scores and friends' rooms (25 Dec 2026)

- `/student/tests` is the one place for tests and own scores (`/src/tests/`, `GET /api/results`). A new test is one more entry in `allTests`. The sample Entry Test and Final Lab are gone.
- A job is also a list of tests: `toTake` in `GET /api/hiring/jobs`. `?job=` on a test page keeps it, and `NextInJob` offers the next one.
- Employers see new applications under the bell on `/employer` (`/api/hiring/notifications`, codes only).
- Admin: `POST /api/admin/students/{code}/analysis` scores a student as the average of the best result in each test. The AI writes the text only.
- Friends start a group discussion at any time with a room code. See the end of `contracts/peer-teaching.md`.

## 18. Admin code, submitting and answers (25 Dec 2026)

- `/admin` opens with `ADMIN_CODE` (`POST /api/auth/admin-code`), from the Admin button at the top right, or with a reviewer account. The code gives the reviewer account `admin`; its token stays in that browser tab. Everyone who knows the code can watch the recordings.
- Live test, point steps: a click selects, "Submit answer" sends it, and the first submitted answer is final, also on the server. If the time ends first, the selected word is sent, or else the one under the mouse.
- After the last step the student presses "Submit my test". Until then the test counts as not submitted.
- The admin replays mouse, selections and typing together with the video (`GET /api/admin/live-tests/{id}/replay`).
- A person reviews a live test only when its student asks (`POST /api/results/live-tests/{id}/ask-review`, once, below the pass mark). Approving gives the badge; the score never changes. The queue is `/reviewer`.
- The AI scoring of a student (`backend/app/scoring.py`) runs by itself after each checked test and each discussion report.
- The seed adds four open made-up jobs (`OPEN_JOBS` in `backend/app/seed.py`), also online.

## Oral tests

`oral-1` and `oral-2` are live tests whose steps have `kind: oral` (integrity/oral.py, src/test-lab/OralWalk.jsx). A question is
said in pieces (`say`), each with its own recording and its highlighted boxes (`on`). The microphone starts by itself after the
question, and `POST /api/live-tests/{id}/steps/{stepId}/speak` takes the answer. Recording, badge, admin replay and review are the
same as for a live code test. After changing a sentence, run `scripts/make_audio.py`. Looking away is only noted for the admin.
