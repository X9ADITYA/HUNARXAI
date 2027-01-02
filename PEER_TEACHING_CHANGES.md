# Peer teaching test and admin panel: everything done

Written 25 Dec 2026, updated the same night after the employer work was merged in. For anyone who continues this work.

- Folder: `D:\HUNARXAI`, branch `abhishek/test-flow`, on top of commit `f0caa8e`.
- Commit `9624ecf`, "Add peer teaching test and admin panel". It is on GitHub in that branch, not in `main`.
- Commit `8cf9674` (saved by another session) has the start-now test page and `DEMO_FEATURES.md`. Also on GitHub.
- Not committed yet: this update, small corrections in `DEMO_FEATURES.md`, and one line in `src/app/AppRoutes.jsx` that keeps the test page out of the public build.
- Other sessions work in the same folder. Do not run `git stash`, `git checkout`, `git reset`, `git clean` or `git add -A` there.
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

**Start-now test page** (`/student/peer/try`, added later). One person plays both students on one page, with no booking and no waiting: it goes live about 7 seconds after the button. A bar shows who is speaking, and only that student is recorded. It uses the demo accounts, works only on a development server, and is left out of the public build.

**Demo file** (`DEMO_FEATURES.md`): all features in simple words, what to film, a 3-minute draft script and a checklist.

## 2. Files

Added later, in commit `8cf9674`:

```text
src/peer/QuickTry.jsx     the start-now test page
src/app/AppRoutes.jsx     its address, development only
src/peer/LiveCall.jsx     option to switch off the partner's sound (noSound)
src/peer/PeerRoom.jsx     the Report part can now be used by the new page
DEMO_FEATURES.md
```

New in commit `9624ecf`:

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

**Made by other sessions, not here:** the live code test (`src/test-lab/`, `integrity/live.py`, `integrity/livetest.py`, `public/audio/`) and the employer pages, badges and resumes (notes in `SESSION2_CHANGES.md`).

## 3. Merge status

- The employer branch is merged into `abhishek/test-flow` (commit `552338c`, done by another session). The database steps are now 0008 and 0009 (peer teaching) and 0010 (employer).
- All automatic tests pass on the merged code.
- GitHub has the branch up to `8cf9674`.
- Left to do: commit and push the last small changes named at the top, then merge the branch into `main`.

## 4. Settings and first start

- `SARVAM_API_KEY`: used for speech, questions and marking. `GEMINI_API_KEY`: backup.
- Optional: `TURN_URL`, `TURN_USERNAME`, `TURN_PASSWORD` for networks that block direct video calls; `PEER_AI_CHALLENGES=true` to let Gemini write the challenges (they can contain mistakes).
- `REVIEWER_EMAILS`: the Google emails that may open `/reviewer` and `/admin`. Locally, the demo reviewer also works.
- `UPLOAD_DIR` must be a mounted volume on Railway, or recordings are lost on redeploy. About 25 MB per student for a full session.
- The database needs migrations 0008 to 0010. `scripts/dev_server.py` runs them when it starts, so restart it.

To try it alone (development server only): open `http://localhost:5173/student/peer/try` and press the button.

To try the real version with two windows: open `http://localhost:5173/student/peer?as=student-a` and `?as=student-b` in two tabs, then set Pace to Quick (it starts on Full, 22 minutes) and press "Start in 2 minutes" on `http://localhost:5173/reviewer/peer`.

## 5. What was tested

On the merged code, 25 Dec, late evening:

| Check | Result |
|---|---|
| Backend tests | 126 of 126 passed |
| Integrity tests | 90 of 90 passed |
| Frontend tests, lint, build | 83 of 83 passed, lint and build clean |
| Full quick session in a browser, 2 students, real pages, backend, database and AI | Passed: joining, live video, moderator questions, 25 voice and 25 video pieces per student, both reports, admin page. No page errors |
| Start-now page, full run with real AI | Passed: live after 7 seconds, all 7 steps, both reports. No page errors |

Both browser runs used a fake camera and a computer voice in English, on one computer. The voice talked mostly about other topics, and Teaching got 0% to 25%, as it should.

Earlier, before the merge:

- Full quick session with 4 simulated students, AI off: both rounds, right partners and topics, all 48 voice and 48 video pieces kept.
- 4 students in a browser against a stand-in server: call, reload, mute and failed uploads.

The backend tests need `TEST_DATABASE_URL` pointing at a local database called `hunar_test`, which they wipe:

```bash
cd backend && TEST_DATABASE_URL="postgresql+psycopg://postgres:postgres@localhost:5432/hunar_test" ../.venv/Scripts/python -m pytest -q
cd integrity && ../.venv/Scripts/python -m pytest -q
npm run lint && npm run test && npm run build
.venv/Scripts/python demo/peer_simulation.py    # about 8 minutes, own ports and database
```

## 6. Not tested

- Real people, cameras and microphones. Do this first. Also two computers, different networks, a TURN relay.
- 4 students in the browser with the real backend and AI. Only 2 were tried.
- Hindi or mixed speech with Sarvam, using real audio.
- Safari and Firefox. Browsers that cannot record WebM are asked to use Chrome or Edge.
- 40 students at once, and anything on Vercel or Railway.
- Clicking through the employer pages and the live code test after the merge. Only their automatic tests were run.

## 7. Known limits

- "Learning" shows "Not enough to judge" when the partner did not fully explain any key point. This is on purpose: nobody is marked down for what they were never taught.
- On one computer, two windows share one microphone, so the report can mix the two students. The start-now page avoids this.
- Reloading the page loses the piece being recorded (up to 20 seconds) and repeats the microphone check.
- On slow internet most video goes up after the test. Video not sent within 10 minutes is dropped; voice is kept.
- Voice that arrives more than 20 seconds after the end is kept but is not in the report until someone runs the check again.
- All groups in one session get the same four challenges.
- Error messages from the server are in English on the Hindi pages too.
- Test databases left on this computer: `hunarx_peer_test`, `hunarx_admin_test`, `hunarx_peer_demo`.
