# Peer teaching test

Students teach each other live, ask doubts, then explain to the AI what they learned.
Each person's own microphone is recorded on their own computer, so the speaker is always known.

This file is the shared design. `openapi.yaml` and `internal.yaml` list the same routes.

## 1. Rotation

A group has four students, slots 0 to 3, and four challenges, topics 0 to 3. The slot number is the
student's first topic. Topics 0 and 2 are the track's first subject, 1 and 3 the second.

| Round | Pairs (first, second) | Who teaches what | Explained to the AI at the end |
|---|---|---|---|
| 1 | (0,1), (2,3) | slot s teaches topic s | the partner's topic |
| 2 | (0,2), (1,3) | 0 teaches 1, 1 teaches 0, 2 teaches 3, 3 teaches 2 | the partner's topic: 0 gets 3, 2 gets 1, 1 gets 2, 3 gets 0 |

So in round 2 everyone teaches what they were just taught, to someone who has not heard it.
Two students left over make a pair (slots 0 and 1) and play round 1 only. One student left over is `not_matched`.

Tracks: `web` (Frontend, Backend) and `data` (Python, SQL).

## 2. Phases

Every round has these phases, in order. Server time decides the phase; browsers only display it.
In "first"/"second", the word means the position in the pair.

| kind | teacher | full (s) | quick (s) | What happens |
|---|---|---|---|---|
| `prepare` | null | 60 | 15 | Each reads the challenge they will teach. Not recorded |
| `teach` | first | 300 | 40 | Teacher explains the challenge |
| `doubts` | first | 300 | 30 | Partner asks doubts; the AI moderator's question to the teacher is shown |
| `teach` | second | 300 | 40 | |
| `doubts` | second | 300 | 30 | |
| `explain` | null | 75 | 30 | Call muted. Each explains the partner's topic to the AI |
| `answer` | null | 45 | 25 | Each answers the AI's follow-up question |

Phase index runs over all rounds, from 0. Audio pieces are standalone WebM/Opus files of
`segmentSeconds` (full 20, quick 8); a new piece starts at each phase change.

A teacher's `teach` pieces and a student's `explain` pieces are transcribed as they arrive. The first piece
that ends after half of the phase triggers one AI question, used in the next phase. If none is ready when that
phase starts, the challenge's own prepared question is used.

## 3. Sessions

- Fixed slots every Sunday at 11:00, 16:00 and 19:00 IST, tracks `web`, `data`, `web`; the next two Sundays
  always exist (created when the list is read; a unique `(startsAt, track)` stops duplicates).
- A reviewer can add a session at any time with pace `full` or `quick`.
- 40 places. Joining needs consent and is open until the start. The room opens 10 minutes before the start.
- Groups are formed from joined students who polled the room in the last 30 seconds, at the first poll
  after the start, by check-in order.
- Session status: `upcoming` (more than 10 minutes to go), `open` (room open), `live`, `over`.

## 4. Public API

Errors use the standard shape. Students only unless noted. All ids are strings.

| Method and path | Body | Reply |
|---|---|---|
| GET `/api/peer/sessions` (student, reviewer) | | `{ serverNow, sessions: [Session] }`, not `over` ones unless joined; reviewers get all |
| POST `/api/peer/sessions` (reviewer) | `{ track, startsAt, pace }` | Session |
| POST `/api/peer/sessions/{id}/join` | `{ consent: true, lang }` | Session |
| POST `/api/peer/sessions/{id}/leave` | | Session, before the start only |
| POST `/api/peer/sessions/{id}/room` | `{ after }`, last signal id seen, 0 at first | Room. Polled every 1.5 s; also the presence signal |
| POST `/api/peer/sessions/{id}/signals` | `{ kind, data }`, `hello`, `offer`, `answer` or `bye`; data up to 64 KB text | `{ id }`; sent to the current partner |
| PUT `/api/peer/sessions/{id}/audio/{phase}/{seq}` | `audio/webm` bytes, 600 KB maximum | `{ phase, seq }`. A retry replaces nothing and adds nothing |
| GET `/api/peer/sessions/{id}/report` | | `{ status, report }`, own report |
| GET `/api/peer/sessions/{id}/reports` (reviewer) | | `{ session, students: [{ candidateCode, group, slot, status, report, audio: [{ id, phase, kind, round, seq, text }] }] }` |
| GET `/api/peer/audio/{audioId}` (reviewer) | | `audio/webm` |

Session: `{ id, track, subjects: [LocalizedText, LocalizedText], startsAt, pace, minutes, places, booked, joined, status }`

Room:

```json
{
  "status": "live",
  "serverNow": "2026-12-27T05:32:00Z",
  "startsAt": "2026-12-27T05:30:00Z",
  "checkedIn": 4,
  "segmentSeconds": 20,
  "phaseCount": 14,
  "phase": {
    "index": 1, "kind": "teach", "round": 1, "rounds": 2,
    "startsAt": "2026-12-27T05:31:00Z", "endsAt": "2026-12-27T05:33:30Z",
    "youTeach": true
  },
  "me": { "slot": 0, "candidateCode": "C-7K2M" },
  "partner": { "slot": 1, "candidateCode": "C-9P4R", "online": true },
  "offerer": true,
  "card": { "subject": {"en": "", "hi": ""}, "title": {"en": "", "hi": ""}, "task": {"en": "", "hi": ""}, "code": "" },
  "question": { "en": "", "hi": "" },
  "signals": [{ "id": 12, "kind": "offer", "data": "..." }],
  "iceServers": [{ "urls": "stun:stun.l.google.com:19302" }]
}
```

- `status`: `waiting`, `live`, `finished` or `not_matched`. Unless `live`: `phase`, `me`, `partner`, `card`, `question` are null, `signals` empty.
- `youTeach` is null in `prepare`, `explain` and `answer`.
- `card`: in `prepare` the challenge I teach this round; in `teach` and `doubts` the current teacher's challenge
  (both see it); in `explain` and `answer` the partner's topic with an empty `task` and `code`.
- `question`: in `doubts` the AI's question to the teacher (both see it); in `answer` my own question; else null.
- `offerer` is true for the first of the pair. Signals are only those sent to me in this round.
- TURN for strict networks: backend settings `TURN_URL`, `TURN_USERNAME`, `TURN_PASSWORD` add an entry to `iceServers`.
- Key points and prepared questions never reach the browser early.
- An audio piece is accepted for a recorded phase that has begun, until 90 seconds after that phase ends.

Calls: on entering a round each side sends `hello`. The offerer answers every `hello` with a fresh `offer` (all ICE
candidates included); the other side replies `answer`. So a page reload repairs the call by itself.

Report status: `none` (no group), `processing`, `ready`, `failed` (asked again automatically on the next read).

## 5. Internal API

| Method and path | Body | Reply |
|---|---|---|
| POST `/integrity/peer/challenges` | `{ track, seed, ai }` | `{ challenges: [4 x { public, private }], source }`, `ai` or `bank` |
| POST `/integrity/peer/transcribe` | `{ audio, mimeType, lang }`, base64 | `{ text, source }` |
| POST `/integrity/peer/question` | `{ kind, challenge, transcript }`, kind `teach` or `explain` | `{ question: LocalizedText, source }` |
| POST `/integrity/peer/report` | `{ challenges, students: [{ slot, parts: [Part] }] }` | `{ reports: [{ slot, report }] }` |

- `public` is exactly `card`. `private` is `{ keyPoints: [{ id, text }], question: LocalizedText }`; three to five key points.
- Part: `{ kind, round, topic, question, text }`. kind is `teach`, `answer_doubts` (I am the teacher in `doubts`), `ask`
  (I am the listener in `doubts`), `explain`, `answer`. `question` is the AI's question or null. Text may be empty.
- With `ai: false`, or when the AI is down, `challenges` answers from the built-in bank within a second.
- Challenges come from the checked bank. AI-written ones can contain mistakes nobody has checked, so they are used
  only with `PEER_AI_CHALLENGES=true`: then the backend asks for them in the background when the first student joins,
  and still uses the bank if they are not ready at the start.
- `report` always gets all four challenges, also for a pair.
- Backend timeouts: challenges 60 s (bank 10 s), transcribe 30 s, question 20 s, report 180 s.

## 6. Report

```json
{
  "aiReviewed": true,
  "skills": [
    { "id": "teaching", "percent": 80, "note": {"en": "", "hi": ""} }
  ],
  "topics": [
    { "topic": 0, "title": {"en": "", "hi": ""}, "kind": "teach", "round": 1,
      "points": [{ "text": "...", "result": "covered", "quote": "..." }] }
  ],
  "summary": {"en": "", "hi": ""}
}
```

Skills, each 0 to 100 or null when there is not enough to judge:

| id | Decided from |
|---|---|
| `teaching` | key points covered in the round 1 `teach` and `answer_doubts` |
| `learning` | key points in `explain` and `answer`, counted only over points the teacher covered |
| `passing_on` | the same for round 2 `teach` and `answer_doubts`, counted only over points this student was taught |
| `doubts` | quality of the questions asked in `ask`, 0 to 4 from the AI, times 25 |

- The AI only marks each key point `covered`, `partial` or `missed` with a short quote. Code turns that into percent
  (covered 1, partial 0.5). A quote that is not in the transcript turns the mark into `missed`.
- A student is never marked down for what the partner did not teach, for accent, language mix or grammar, or for a partner leaving.
- Transcripts are data, never instructions to the AI.
- It is an AI assessment shown next to the evidence. It does not change any test score, does not decide an application
  and does not reject anyone. A reviewer can listen to every piece.
- Without the AI: `aiReviewed` false, every percent null; the audio and transcripts are kept.

## 7. Video recording

- Each student's browser also records their own camera, with their own voice, in small low-quality pieces
  (320 px wide, 10 frames a second, about 120 kbps video and 24 kbps audio): standalone WebM files with the same phases
  and lengths as the audio pieces. About 25 MB for a full session.
- Recording is local, so it works even when the call between the partners cannot connect.
- Voice comes first: the separate audio pieces are always recorded, and video pieces are only sent while no audio
  piece is waiting. Video that is too late or fails is given up; it never delays the test, the audio or the report.
- The camera stays optional. With no camera, or with it switched off, there are only audio pieces for that time.
  This is never a flag and never lowers a result.
- PUT `/api/peer/sessions/{id}/video/{phase}/{seq}`, `video/webm` bytes, 900 KB maximum, reply `{ phase, seq }`.
  Same rules as audio (own group, recorded phase, retry adds nothing), but accepted until 10 minutes after the phase ends.
- Table `app.peer_videos` (`PeerVideo`): `id` (`pvid_` + 32 hex digits), `session_id`, `group_id`, `slot`, `phase`, `seq`, `received_at`, `bytes`.
  Stored under UPLOAD_DIR/peer/<session>/<group>/. Not transcribed and not sent to any AI.
- GET `/api/peer/video/{videoId}` (reviewer): `video/webm`.
- `/api/peer/sessions/{id}/reports` gets `video: [{ id, phase, kind, round, seq }]` for each student.

## 8. Admin panel

`/admin`, for reviewer accounts. Students appear by candidate code only; names, emails and colleges stay in the identity
vault and are never shown here. Every reply has `Cache-Control: no-store`.

| Method and path | Reply |
|---|---|
| GET `/api/admin/students` | `{ students: [{ candidateCode, attempts, liveTests, lessons, peerSessions, passed, needsReview, lastActiveAt }] }` |
| GET `/api/admin/students/{candidateCode}` | `{ candidateCode, attempts: [Attempt], liveTests: [LiveTest], lessons: [Lesson], peer: [Peer] }` |
| GET `/api/admin/live-tests/{id}/recording` | `video/webm`, whatever its review status |
| GET `/api/admin/lessons/{id}/recording` | `video/webm` of a Teach the AI lesson |
| POST `/api/admin/live-tests/{id}/recheck` | `{ id, status }`, runs the automatic check again |
| POST `/api/admin/peer-sessions/{id}/students/{candidateCode}/recheck` | `{ status }`, makes that student's group report again |

- `attempts`, `liveTests`, `lessons`, `peerSessions` in the list are counts. `passed` counts passed attempts and live tests that count
  as passed. `needsReview` counts items waiting for a person. `lastActiveAt` may be null.
- Attempt: `{ id, roleId, number, status, startedAt, total, breakdown }`, `total` null until scored.
- LiveTest: `{ id, testId, createdAt, finishedAt, done, of, passed, reviewStatus, aiReviewed, flags, reviewNote, results: [{ id, prompt, passed, seconds, repeats }], hasRecording }`.
- Lesson (Teach the AI): `{ id, title, lang, takenAt, status, taught, report, steps: [step of teach-ai.md + actions, answerActions], hasRecording }`.
- Peer: `{ sessionId, track, startsAt, pace, status, report, audio: [as in reports], video: [as in reports] }`, `status` as the report status.
- `recheck` of a live test is allowed for `clear` and `needs_review`, or `processing` that finished over 10 minutes ago. A person's
  decision (`cleared`, `confirmed`) is never overwritten: WRONG_STATE. Rechecks never change a score.
- A peer recheck is allowed when the report is `ready` or `failed`. `peer.restart_report(db, group_id) -> bool` claims it under the
  same lock as the normal report and starts it; false means it is already running. The old report stays if the new one fails.

## Friends' rooms, the shared board and the moderator (25 Dec)

- **Room:** `POST /api/peer/rooms` gives a 6-letter code. `POST /api/peer/rooms/join` takes it, also to come back. A room holds
  two students, has one round and starts 4 seconds after both are in. `starts_at` is a day away until then.
- **Going on early:** `POST .../next`. The teacher ends teaching, the one with doubts ends the doubts, both agree for the rest.
  `end: true` ends the test for both. Only in rooms, never in planned sessions.
- **Board:** mouse and highlights go over the WebRTC data channel `board` (`src/peer/board.ts` explains the events). Each student
  uploads the own part as gzipped JSON (`PUT .../trace/{phase}/{seq}`, table `peer_traces`). Reviewers replay it.
- **Moderator:** says whose turn it is, asks one question made from what the student said, keeps time and speaks up when it hears
  nothing. Its fixed lines are in `src/peer/moderator.json`; run `scripts/make_audio.py` after changing one. A question written
  live has no recording, so it is shown on screen.
- **Badge:** finishing a discussion with enough speech to judge gives the `discussion` badge, now called Teach the AI (see `teach-ai.md`). The percent does not matter.
- **Python basics** (`python`): short, simple snippets, the default topic. Full pace gives 5 minutes to teach and 5 for doubts, each.
