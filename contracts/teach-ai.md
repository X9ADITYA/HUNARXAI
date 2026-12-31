# Teach the AI (first version)

A student teaches a topic to the AI. They talk, type code, type notes and highlight. The camera
records them. Mouse, highlights and typing are saved as events (a replay, not a screen video).
After each step the AI asks one doubt like a learner. At the end there is a report.

## Fixed rules

- Three steps per session: 1 "What it does", 2 "Walk through the code", 3 "Run it and show an edge case".
- Code runs **only in the student's browser** (Web Worker; JavaScript, and Python through Pyodide
  loaded from its CDN). The server never runs it.
- Speech is turned into text on the server with the existing code in `integrity/hearing.py`,
  never with the browser's speech recognition.
- The report never changes a test score.
- A finished lesson gives the Teach the AI badge when the student said or typed at least 10 words in each step.
  The report's score does not decide it. The badge id is `discussion`: it took the place of the group
  discussion badge, and those who earned it with a discussion keep it.
- If the AI is unreachable: the doubt is a fixed question for that step, and the report is `failed`.
  The session is still saved.

## Topics (kept in the backend)

`[{ id, title, language: "python" | "javascript", starterCode }]`. Three small ones.

## Public API (backend, `/api/teach`, student token)

| Method and path | Request | Reply |
|---|---|---|
| GET `/api/teach/topics` | | `[Topic]` |
| POST `/api/teach` | `{ topicId, lang: "en" \| "hi", consent: true }` | Session |
| GET `/api/teach` | | `[{ id, topicId, title, takenAt, status, score }]`, newest first |
| GET `/api/teach/{id}` | | Session |
| POST `/api/teach/{id}/events` | `{ events: [Event] }` | `{ accepted: number }` |
| POST `/api/teach/{id}/steps/{n}/doubt` | `multipart`: `audio` (optional file, the step's speech, 2 MB most), `code`, `notes`, `output` | `{ heard, question }` |
| POST `/api/teach/{id}/steps/{n}/answer` | `multipart`: `audio` (optional), `text` (optional) | `{ heard }` |
| PUT `/api/teach/{id}/recording/{seq}` | raw webm piece (camera), 100 MB in all | `{ seq }` |
| POST `/api/teach/{id}/finish` | `{ chunks }` | Session |

Session: `{ id, topic, lang, status: "open" | "processing" | "ready" | "failed", steps:
[{ n, title, heard, code, notes, output, question, answer }], report }`.
`report` is null until ready: `{ score: 0-100, explained: [string], mistakes: [string], missed: [string] }`.

Event: `{ t: milliseconds from start, type: "pointer" | "select" | "code" | "notes" | "run" | "step", data: {} }`.

## Internal API (integrity, header `X-Service-Key`)

| Method and path | Request | Reply |
|---|---|---|
| POST `/integrity/teach/doubt` | `{ lang, topic, stepTitle, code, notes, output, audioBase64, audioType }` (audio may be empty) | `{ heard, question }` |
| POST `/integrity/teach/hear` | `{ lang, audioBase64, audioType }` | `{ heard }` |
| POST `/integrity/teach/report` | `{ lang, topic, steps: [{ title, heard, code, notes, output, question, answer }] }` | `{ score, explained, mistakes, missed }`, or 503 |

Hindi means Hinglish: English for every coding word.

## Who writes which files

| Part | Files |
|---|---|
| AI | `integrity/teach.py`, `integrity/test_teach.py`, route lines in `integrity/main.py` |
| Server | `backend/app/teach.py`, `models.py` (new table only), migration `0012`, `main.py` (register the router), `backend/tests/test_teach.py` |
| Screen | `src/teach/`, route `/student/teach` in `src/app/AppRoutes.jsx`, one link on `src/tests/TestsPage.jsx` |
