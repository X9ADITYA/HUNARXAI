# HunarX: full context

Written 25 Dec 2026. One file to understand what we are building, then the video script.

## 1. Problem statement

AI has made cheating very easy. Students use it to write resumes, apply to hundreds of jobs at once and answer online tests. Employers are flooded with applications that all look good, and spend money, time and people on interviews to find out who is real. Skilled students get lost in the pile and never get a call. As cheating grows, assessment has to grow with it.

## 2. What HunarX is

A hiring platform where a student proves job skill through tests that are built to be hard to cheat with AI, earns badges, and is shortlisted on that proof. The employer does not see name or college before the student accepts an interview call.

Tagline: **Let your skill speak first.**
Goal: a HunarX badge becomes the most trusted proof of skill, with tests that keep improving as cheating methods do.

## 3. How it works

1. The employer posts a job. AI suggests the badges it needs; the employer can change them.
2. The student sees the badges a job asks for. A missing badge means taking that test first.
3. The student applies.
4. The employer sees a candidate code, badges and results, and shortlists.
5. The employer sends an interview call. The student has 72 hours to accept.
6. Only then do name, email, phone, college and resume open.

## 4. The assessments

### Coding test (built)
- Camera and microphone check first. Computer only.
- The question is only spoken. The student points, clicks to select, submits and edits code against a timer.
- Python, SQL and JavaScript, two levels each. English and Hindi (Hinglish).
- A doubt can be asked by voice. The helper explains the question and is told never to give the answer.
- After submitting, the recording is checked for signs of cheating (another person, a phone, reading off screen, someone dictating). Screen rules cover pasting and leaving the tab.
- Flags are information for the admin and do not hold a test back.
- The score comes from tasks done. The AI summary also uses time taken and repeats.
- The admin can replay mouse, selections and typing with the video.
- A person reviews a test only if a student below the pass mark asks.

### Group discussion / peer teaching (built)
- Students teach each other on a live call, in pairs, in groups of up to four.
- An AI moderator gives the topic, asks follow-up questions and reports who understood, quoting their words.
- What is said goes to AI. The video is stored and not sent to AI.
- Sessions can be scheduled, or friends can start one with a room code.

### Spoken test (built)
- Tests, then Data structures: linked lists (level 1), or stack, queue and tree (level 2). Four questions each.
- A picture appears and a recorded voice asks about it, lighting up the parts it names. Up to 3 replays.
- The microphone starts by itself. 25 seconds to answer in English, Hindi or Hinglish; it stops after a long pause or "I am done".
- Every main question is followed by a cross question on the same picture. We wrote all the questions, so every student gets the same test.
- Sarvam turns speech into text (Gemini as backup). AI marks the idea, not grammar or accent. 3 of 4 earns the badge.
- The camera records. Looking away shows a warning and is noted for the admin; the score does not change.
- The admin can watch and read each answer. A student who fails can ask for a human review.

### Cross questions made live from the answer (idea, not built)

## 5. Technology

- Website: React and Vite, on Firebase Hosting: https://hunarx-96baa.web.app
- Servers: FastAPI (backend and integrity service) and PostgreSQL on Azure
- Login: Firebase
- AI: Google Gemini (voice helper, recorded instructions, recording check), Sarvam (speech and moderator), Runware (backup for badge suggestions)
- Live call: WebRTC

## 6. Where it stands

- Website and servers are online. Google login and a live test are not yet tried online.
- Not tried: peer teaching on two computers with real microphones.
- No real users yet. All demo data is made up.

## 7. Claims to avoid

- "Impossible to cheat": say "built to be hard to cheat with AI".
- "AI judges mouse movements or doubts": it does not.
- "The AI invents the questions on the spot" in the spoken test: we wrote them.

---

## 8. Video script

Target length about 4 minutes. Speak calmly, and pause between parts.
Stop the voice-over wherever the app itself is speaking.

### 0:00 - The problem
*Screen: you on camera, then a pile of resumes.*

"Not long ago, a good resume meant something. It took effort to write, and it told an employer who you were.

Today, AI can write that resume in seconds. It can answer the online test too. A student can apply to hundreds of jobs in a single afternoon.

So employers are buried under applications that all look excellent. They spend money on interviews, weeks of time, and the energy of their best people, only to find that the skill on paper is not there.

And somewhere in that pile is a student who really can do the job, and who never gets a call.

Cheating has evolved. Assessment has to evolve with it."

### 0:45 - Introducing HunarX
*Screen: the logo, then the home page.*

"Meet HunarX, a place where talent does not need a famous college to speak for it. Here, your work is your introduction."

### 0:55 - The employer posts a job
*Screen: post a job, press Suggest badges.*

"It begins with the employer. They describe the role in plain words, and our AI suggests the skill badges it calls for. The employer can accept them, or choose their own."

### 1:10 - The student earns the badges
*Screen: the student's job page with a missing badge, then "Take the test".*

"A student who likes the job can see exactly what it asks for. If a badge is missing, the door is not closed. They take the test, earn the badge, and then apply."

### 1:28 - The coding test
*Screen: camera and mic check, a click-and-submit step, then an edit. Let the app's voice be heard.*

"These are not ordinary tests. A multiple-choice question can be photographed and handed to ChatGPT in moments.

In HunarX, there is nothing to photograph. The question is never written on the screen. You hear it. Then you work directly on the code, pointing, selecting and editing, while the timer runs and your camera and microphone stay on."

### 2:10 - Asking a doubt
*Screen: ask a doubt, play the reply.*

"And if something is unclear, just ask. An AI helper explains the question aloud, in English or Hindi. It helps you understand the problem, and it is told never to hand you the answer."

### 2:27 - After you submit
*Screen: Submit my test, then the admin replay.*

"Once you submit, your recording is checked for signs of cheating, and your score reflects what you got right and how quickly. Every click and keystroke can be replayed, so a result is never just a number."

### 2:43 - The spoken test
*Screen: Tests, Data structures, the linked list. Let the question, the highlight and your spoken answer be heard.*

"Now, a test with nothing to type at all.

A picture appears, and a voice asks about it, lighting up each part as it speaks. You answer aloud, in English, Hindi or a mix. Then comes a cross question, to see whether you truly understood."

### 3:13 - The group discussion
*Screen: two windows, the AI moderator's question, then the report.*

"But the truest test of understanding is teaching.

In our group discussion, you explain a topic to another student, and they question you. Then the roles change, and you are the one asking. An AI moderator sets the topic, listens to what is said, and asks its own follow-up questions.

It all happens live. When someone is waiting for your answer, there is no quiet moment to go and ask a chatbot."

### 3:48 - Blind shortlisting
*Screen: apply, the employer's candidate list, interview call, student accepts, name opens.*

"When the student applies, the employer sees a code, scores and badges. No name. No college. Only proof.

The name is revealed only when the student accepts an interview call."

### 4:05 - What comes next
*Screen: you on camera, then the logo.*

"Next, we want the spoken test to cross-question you live, digging deeper into whatever you just said.

Because this is our promise: as cheating grows smarter, so will our tests. We want a HunarX badge to become the most trusted proof of skill in the world.

HunarX. Let your skill speak first."

### Other taglines to choose from

- "Let your skill speak first." (used above)
- "Prove it, and be seen."
- "Judged by your work, not your address."
