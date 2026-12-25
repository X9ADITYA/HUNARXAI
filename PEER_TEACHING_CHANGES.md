# Peer teaching test and admin panel: everything done, and how to merge it

Written 25 Dec 2026, 21:20 IST, for whoever merges this.

- Folder: `D:\HUNARXAI`, branch `abhishek/test-flow`, on top of commit `f0caa8e`.
- Committed on that branch as "Add peer teaching test and admin panel". Not pushed yet.
- Do not run `git stash`, `git checkout`, `git reset`, `git clean` or `git add -A` in that folder: it also holds another session's uncommitted files (see "Not part of this").
- Full design: `contracts/peer-teaching.md`. Short version: `AGENTS.md`, section 14.

## 1. What was built

**Peer teaching test** (`/student/peer`). Students in groups of four teach each other live on our own page.

1. Round 1: student 1 teaches frontend to student 2, then student 2 teaches backend to student 1. The listener asks doubts. Students 3 and 4 do the same with other challenges.
2. Each student explains to the AI what they learned, and answers its follow-up question.
3. Round 2: the pairs swap (1 with 3, 2 with 4). Everyone teaches what they were just taught to someone who has not heard it.
4. Each student gets a report.

- Two tracks: `web` (Frontend, Backend) and `data` (Python, SQL). 12 checked challenges, 3 per subject.
- Fixed sessions every Sunday at 11:00, 16:00 and 19:00 IST. A reviewer can add more. Full: about 22 minutes. Quick: 7.
- Two students left over do round 1 only. One left over has to join another session.
- Live video call between the partners (WebRTC, browser to browser). Page reload repairs the call.
- Each browser records only its own microphone and camera, compressed, in small pieces. So the speaker is always known, and recording goes on even if the call fails. The camera is optional.
- Sarvam does speech recognition, the moderator's questions and the marking. Gemini is the backup.
- The AI marks each key point with a quote, and code checks that the quote was really said. Code computes the percents. The report never changes a test score or rejects anyone.
- Student pages are in English and Hindi.

**Reviewer page** (`/reviewer/peer`): add a session, "Start in 2 minutes", reports, transcripts, voice and video.

**Admin panel** (`/admin`, reviewer accounts): every student by candidate code, with tests, scores, flags, recordings, voice, video and transcripts. "Run the AI check again" never overwrites a person's decision. No names or emails are shown, to keep hiring blind.

## 2. Files in the commit

New:

```text
PEER_TEACHING_CHANGES.md
contracts/peer-teaching.md
backend/app/peer.py  backend/app/peer_plan.py  backend/app/admin.py
backend/alembic/versions/20261225_0008_peer_teaching.py
backend/alembic/versions/20261225_0009_peer_videos.py
backend/tests/test_peer.py  backend/tests/test_peer_plan.py  backend/tests/test_admin.py
integrity/peer.py  integrity/peer_bank.py  integrity/test_peer.py
src/peer/  src/admin/
demo/peer_simulation.py
```

Changed:

```text
.env.example  AGENTS.md  backend/README.md
backend/app/config.py  backend/app/integrity_client.py  backend/app/main.py  backend/app/models.py
contracts/internal.yaml  contracts/openapi.yaml
integrity/hearing.py  integrity/main.py  integrity/review.py  integrity/test_review.py
src/app/AppRoutes.jsx  src/app/routes.test.jsx  src/components/Sidebar.jsx
src/hiring/ReviewerPage.jsx  src/hiring/StudentJobs.jsx  src/hiring/common.jsx
```

**Not part of this** (another session is still editing the live code test; leave these for it):

```text
integrity/live.py  integrity/livetest.py  src/test-lab/  public/audio/36ab664496df069a.mp3
public/audio/da704c768b451b6e.mp3  SESSION2_CHANGES.md
```

## 3. How to merge

There are three pieces of work: this one, the live code test edits in the same folder, and the employer work on `abhishek/employer-hiring` (commit `a45fa8f`, folder `D:\HUNARXAI-session2`, notes in `SESSION2_CHANGES.md`).

1. Done: the files in section 2 are committed on `abhishek/test-flow`.
2. Let the live code test session commit its own files.
3. Merge `abhishek/employer-hiring` into `abhishek/test-flow`, and fix the points below.
4. Run all checks in section 5, then merge to `main`.

Known clashes with `abhishek/employer-hiring`:

| Where | Problem | Fix |
|---|---|---|
| `backend/alembic/versions/` | Both have revision `20261225_0008` | Rename theirs to `20261225_0010_employer_hiring.py`, `revision = "20261225_0010"`, `down_revision = "20261225_0009"` |
| `backend/app/admin.py` | Imports `_actions_done` and `test_state` from `app.hiring`; that branch moved them | `from app.badges import actions_done, test_state` and `from app.hiring import LiveTestId`; use `actions_done` in the file |
| `src/admin/StudentPage.jsx` | Uses `testName` from `src/hiring/common.jsx`, which that branch removed | Use its `Badge`, or keep `testName` |
| `src/hiring/common.jsx` | Both changed `request` | Keep their version, and keep returning a blob for `audio/` as well as `video/` replies |
| `src/hiring/StudentJobs.jsx` | They rewrote the page | Take theirs, and add the link to `/student/peer` again |
| `integrity/review.py` | They changed `suggest` (Runware backup); `_ask` is changed here (Sarvam first where asked, new `_send`) | Keep both |
| `backend/app/models.py`, `contracts/*.yaml`, `AGENTS.md`, `.env.example` | Both added parts | Keep both sides |

## 4. Settings and first start

- `SARVAM_API_KEY`: used for speech, questions and marking. `GEMINI_API_KEY`: backup.
- Optional: `TURN_URL`, `TURN_USERNAME`, `TURN_PASSWORD` for networks that block direct video calls; `PEER_AI_CHALLENGES=true` to let Gemini write the challenges (they can contain mistakes).
- `REVIEWER_EMAILS`: the Google emails that may open `/reviewer` and `/admin`. Locally, the demo reviewer also works.
- `UPLOAD_DIR` must be a mounted volume on Railway, or recordings are lost on redeploy. About 25 MB per student for a full session.
- The database needs migrations 0008 and 0009. `scripts/dev_server.py` runs them when it starts, so restart it.

To try it on one computer (development server only): open `http://localhost:5173/student/peer?as=student-a` and `?as=student-b` in two tabs, then press "Start in 2 minutes" on `http://localhost:5173/reviewer/peer`.

## 5. What was tested

| Check | Result |
|---|---|
| Backend tests | 121 passed |
| Integrity tests | 88 passed |
| Frontend tests, lint, build | 76 passed, both clean |
| Full quick session, 4 simulated students, real backend and database, AI off, text instead of sound | Passed: both rounds, right partners and topics, all 48 voice and 48 video pieces kept, retries added nothing, 4 reports made (without marks, as the AI was off) |
| Student pages in a browser with fake cameras and microphones | Worked with 4 students against a stand-in server: call, reload, mute, failed uploads. Video recording was checked separately with 2 students |
| Admin panel in a browser | Worked with made-up data |
| Real Sarvam calls | One English voice clip written down; one question and one report for 2 made-up students, all sensible |

The backend tests need `TEST_DATABASE_URL` pointing at a local database called `hunar_test`, which they wipe:

```bash
cd backend && TEST_DATABASE_URL="postgresql+psycopg://postgres:postgres@localhost:5432/hunar_test" ../.venv/Scripts/python -m pytest -q
cd integrity && ../.venv/Scripts/python -m pytest -q
npm run lint && npm run test && npm run build
.venv/Scripts/python demo/peer_simulation.py    # about 8 minutes, own ports and database
```

## 6. Not tested

- The student pages together with the real backend. Do this first.
- Real cameras and microphones, two computers, different networks, a TURN relay.
- A full session with the AI switched on.
- Hindi or mixed speech with Sarvam, using real audio.
- Safari and Firefox. Browsers that cannot record WebM are asked to use Chrome or Edge.
- 40 students at once, and anything on Vercel or Railway.
- This work together with the employer branch.

## 7. Known limits

- Reloading the page loses the piece being recorded (up to 20 seconds) and repeats the microphone check.
- On slow internet most video goes up after the test. Video not sent within 10 minutes is dropped; voice is kept.
- Voice that arrives more than 20 seconds after the end is kept but is not in the report until someone runs the check again.
- All groups in one session get the same four challenges.
- Error messages from the server are in English on the Hindi pages too.
- Test databases left on this computer: `hunarx_peer_test`, `hunarx_admin_test`, `hunarx_peer_demo`.
