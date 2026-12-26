# HunarX: features for the demo video

Written 25 Dec 2026, from branch `abhishek/test-flow` at commit `8ae8803` (the employer work is merged in).
Use it to write the script. Part 6 has a ready 3-minute draft.

## 1. The idea in simple words

**One line:** HunarX gets students hired for what they can do, not for their college name.

**The problem**
- Companies filter by college and resume, so good students from small colleges are never seen.
- AI can now write anyone's resume, code and test answers, so normal online tests prove little.

**Our answer**
1. The student proves the skill live, in ways that are hard to hand over to an AI.
2. The employer sees only a code (like `C-7K2M`) and proven badges. No name, no college.
3. The name, contact details and resume open only after the student accepts an interview call.
4. AI helps and flags. Only a person can stop a test from counting.

## 2. What to show, and what to skip

| Page | Address | In the video? |
|---|---|---|
| Live code test | `/student/live-test` | **Yes, main feature** |
| Peer teaching test | `/student/peer` | **Yes, main feature** |
| Employer: "Hire by proof" | `/employer` | **Yes** |
| Student: "Jobs and badges" | `/student/jobs` | **Yes** |
| Reviewer queue | `/reviewer` | Yes, short |
| Admin panel | `/admin` | Yes, short |
| Login | `/login` | Optional |
| Home page | `/student` | 3 seconds, only the top banner |
| Entry Test, Final Test Lab, Learn Free, Applications, Saved, Messages, Dashboard, job feed, and the Company and Reviewer tabs at the top | inside `/student` | **No.** Sample screens with made-up data, not connected to the server |

The home page also shows made-up company names, "413 joined" and prize money. Do not present these as real.

## 3. The two main features

### A. Live code test

**What it is:** a short piece of code is on screen. A voice gives 4 small instructions. The student points with the mouse or edits the code before the timer ends.

**What happens**
1. The student agrees to be recorded, then does a camera and voice check: show face, turn head left and right, say a sentence.
2. Four spoken instructions. The student gets 10 to 15 seconds to point and 30 to 60 seconds to edit. The time starts after the instruction was heard.
3. The instruction is **only spoken, not written**. The screen shows a small animation of the kind of action, a timer ball, and any exact word that must be typed.
4. "Hear it again" works 3 times. "Ask a doubt" lets the student ask the AI helper by voice, up to 3 times per step. The timer stops meanwhile.
5. The helper explains what the instruction means. It is not given the code and is told never to give the answer.
6. The server marks each action. 3 of 4 is a pass.

**Tests available:** Python level 1 and 2, SQL level 1 and 2. English and Hindi.

**Why it is hard to cheat with AI**
- There is no written question to copy into a chatbot.
- There is little time: 10 to 15 seconds to point, up to a minute to edit.
- Camera, microphone and screen activity are recorded. Pasting is blocked. Leaving the tab again and again, or a second face, raises a flag. One short tab switch does not.
- AI watches the recording and raises a flag. A person then decides.

**Easiest test to film: SQL level 1** (`/student/live-test?test=sql-1`)

| Voice says | What to do |
|---|---|
| Point at the name of the table this query reads | Hold the mouse on `sales` |
| Now point at the line that filters the rows | Hold the mouse on the `WHERE` line |
| Change the query to keep only amounts above 200 / 400 / 500 | Change `100` to the number you hear |
| Now show the largest amount first | Add `DESC` after `ORDER BY amount` |

**Line to say:** "There is no question to copy. You hear it, you understand it, you do it."

### B. Peer teaching test

**What it is:** students teach each other on a live video call inside our site. An AI moderator listens, asks a question, and reports who really understood.

**What happens**
1. Students pick a time slot. Sundays at 11:00, 16:00 and 19:00 IST are created automatically.
2. Two students are paired. Each sees a different broken piece of code.
3. Student 1 teaches, student 2 asks doubts, and the AI asks a question about what was just said. Then they swap.
4. Each student explains to the AI what **the other one** taught, and answers one follow-up question.
5. With four students there is a second round: new partners, and you teach **what you learned a few minutes ago**.
6. Each student gets a report: Teaching, Learning, Passing on, Asking doubts. It shows their own words as proof.

**Subjects:** Frontend + Backend, Python + SQL. English and Hindi.
**Length:** about 22 minutes for the full version. For filming use the quick one: about 3.5 minutes with 2 students, 7 with 4.

**Why it is hard to cheat with AI**
- You must explain aloud to a person who asks back.
- The AI's question depends on what you just said, so it cannot be prepared.
- In round 2 you teach something you did not know when the test began.

**Good details to mention**
- Each computer records its own microphone, so we always know who said what.
- Voice and video are compressed and uploaded in small pieces during the call.
- Fair marking: you are not marked down for something your partner never explained.
- Every quote in the report is checked against what the student really said.
- The report never changes a test score and never rejects anyone.

**Real example from our test run (25 Dec):** the code should remove marks below 33 but leaves 15 in the list. The AI asked: *"If 15 takes 20's spot, why does the loop skip checking it next?"* Our test voice talked mostly about something else, and Teaching got only **13%**.

**Line to say:** "You can fake an answer. You cannot fake teaching it."

## 4. The hiring part

### Employer: "Hire by proof" (`/employer`)
- Post a job in plain words: role, company, location, pay, type of work.
- **Suggest badges for this role:** AI reads the job and picks the badges. The employer can change them.
- Candidates appear only as a code with badges and results, for example "SQL · Level 1: 4 of 4 tasks".
- Sort them into New, Shortlisted, Interview calls and Passed over. Add private notes.
- **Call for interview.** The student has 72 hours to answer.
- After the student accepts: **Show contact details** and **Download resume**.

**Line to say:** "The employer sees proof first, and the name last."

### Student: "Jobs and badges" (`/student/jobs`)
- My badges: green is earned, yellow is waiting for a reviewer.
- Each job shows the badges it needs. Apply opens only after earning them. A missing one has a "Take the test" link.
- Contact details and a PDF resume are saved here. Employers see none of it until the student accepts a call.

### Reviewer (`/reviewer`)
- Shows flagged tests with the reason and the recording.
- The person writes a note, then picks **Clear: the test counts** or **Confirm: it does not count**.

**Line to say:** "AI can raise a hand. Only a person can decide."

### Admin (`/admin`)
- All students by code, with search and filters.
- One page per student: tests, scores, flags, recordings, what was said, and peer teaching reports.
- "Run the AI check again" button.

## 5. Before you record

1. Everything must be running: database, `scripts/dev_server.py` and the website on port 5173. All three were up at 21:37 on 25 Dec.
2. Use Chrome or Edge on a computer with a mouse, in a quiet room, with headphones.
3. One browser remembers only one signed-in person. Use **a separate browser profile for each**: student, employer, reviewer. Each page has a "Use the demo ... (local testing)" button.
4. Do these early, because they take time:
   - Pass SQL level 1 as the demo student. The recording check takes a minute or two. If it is flagged, clear it at `/reviewer`, which is also a good shot.
   - Fill in the student's contact details and add a sample PDF resume.
   - Post one job that needs SQL level 1.
5. For peer teaching, open these in two separate windows, so both stay visible:
   - `http://localhost:5173/student/peer?as=student-a`
   - `http://localhost:5173/student/peer?as=student-b`

   **Trying it alone:** open `http://localhost:5173/student/peer/try` and press the button. It starts in about 7 seconds and you play both students. Good for practice; film the real two-window version.

   As the reviewer, open `/reviewer/peer`, choose the subjects, **change Pace to Quick** (it starts on Full, which is 22 minutes), and press **Start in 2 minutes**. Then join in both windows, agree, turn on the microphone and enter.
6. In that session, really explain the code on screen. Teaching lasts only 40 seconds. If the teacher explains nothing correctly, the partner's Learning shows "Not enough to judge".
7. On one computer both windows hear the same microphone, so the report can mix the two people. Mute the one who is not speaking. In the last two steps (Explain to the AI, Answer the AI) both students speak at the same time, so on one computer their words will mix. Two computers are better, but we have not tried that yet.
8. Do one full practice run first. Use only made-up names and a sample resume.

## 6. Draft script, about 3 minutes

| Time | Show | Say |
|---|---|---|
| 0:00 | Your face, or a resume pile | "Good students get rejected because of their college name. And today AI can write anyone's resume and test answers. So how does a company know who is really good?" |
| 0:15 | Home page banner | "This is HunarX. You get hired for what you can do." |
| 0:22 | Live test: camera check | "First, the student proves the skill, live." |
| 0:30 | Two steps: one pointing, one editing. **Keep the voice audible** | "The question is only spoken. There is nothing to copy into ChatGPT, and the clock is running." |
| 0:55 | Press "Ask a doubt" and ask something | "Confused? Ask. It explains the instruction, but it does not give the answer." |
| 1:05 | Result screen | "The server marks every action. Three out of four passes." |
| 1:12 | Peer teaching: both windows in the call | "Next, something AI cannot do for you: teach another person." |
| 1:25 | One student explains the code | "Each student gets a different broken code and teaches it to the other." |
| 1:38 | The AI moderator's question | "The AI listens and asks about what you just said." |
| 1:50 | The report, with a quote | "Then it shows who really understood, with their own words as proof." |
| 2:02 | Employer: type a job, press Suggest badges | "The employer writes the job in plain words. AI suggests what proof to ask for." |
| 2:14 | Candidates list | "They see a code and proven skills. No name. No college." |
| 2:22 | Shortlist, then Call for interview | "They call the person they want, based on proof." |
| 2:28 | Student accepts; employer opens the contact details | "Only when the student says yes does the name appear." |
| 2:38 | Reviewer queue or admin page | "And no one is rejected by a machine. AI can flag, but a person decides." |
| 2:50 | Your face or the logo | "HunarX. Skills first. Opportunities next." |

If you have to cut time, drop the admin page first, then the login. Keep the two tests and the name reveal.

## 7. Say this, not that

| Do not say | Say instead |
|---|---|
| "Impossible to cheat" | "Built to be hard to cheat with AI" |
| "AI decides who is good" | "AI helps, and a person makes the call on flags" |
| "Companies are already hiring here" | "This is a working prototype with made-up data" |
| "Thousands of students use it" | Nothing. We have no real users yet |
| "Works on every phone" | "The live code test runs on a computer" |
| "All data stays with us" | "Voice and recordings are processed by Sarvam AI and Google" |
| "We removed bias" | "The employer does not see name or college before choosing" |

Peer teaching video is stored for a reviewer and is not sent to an AI. The live code test recording **is** sent to Google's AI for the check.

## 8. What was really checked

**Checked on 25 Dec, on the merged version**
- A full quick peer teaching session with 2 students, on the real pages and server with real AI: joining, live video, AI questions, 25 voice and 25 video pieces each, reports, and the admin page. It used a fake camera and a computer voice, on one computer.
- Automatic tests: server 126 of 126, website 83 of 83, AI service 90 of 90.

**Not checked by me, so practise these first**
- The live code test and the employer steps, clicked through in a browser on the merged version. Only their automatic tests were run.
- Real people, real cameras and real microphones in peer teaching.
- Peer teaching on two computers or two networks. Some networks may block the video. Recording is designed to continue even then.
- Four students in the browser with real AI.
- Hindi speech in peer teaching.
- Safari, Firefox, and a public website. Everything here ran on one computer.

## 9. Technology, if someone asks

- Website: React. Server: Python (FastAPI). Database: PostgreSQL. Login: Firebase.
- Sarvam AI: understands speech in peer teaching, asks the moderator's questions and marks the explanations.
- Google Gemini: the voice helper, the recorded instructions, the check of live test recordings, and backup for Sarvam.
- Runware: backup for badge suggestions.
- WebRTC: the video call goes directly between the two students.
- Names and contact details are stored separately from test results.
