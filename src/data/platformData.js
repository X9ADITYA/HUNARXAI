export const ASSETS = {
  heroBanner: '/src/assets/images/benchwork_energetic_hero.jpg',
  eventHackathon: '/src/assets/images/event_hackathon_1798122683090.jpg',
  eventDesignSummit: '/src/assets/images/event_design_summit_1798122687372.jpg',
  eventCareerForum: '/src/assets/images/event_career_forum_1798122685166.jpg',
  techBriefSystems: '/src/assets/images/tech_brief_systems_1798122683819.jpg',
  userAvatar: '/src/assets/images/avatar_user_profile_1798122685488.jpg',
};

export const INITIAL_USER = {
  blindId: 'C-104',
  name: 'Ananya Verma',
  college: 'Dehradun Institute of Applied Tech (Unranked)',
  marks: '7.4 CGPA',
  experienceLevel: 'Fresher',
  headline: 'Frontend Developer · React & Responsive UI',
  email: 'ananya.verma@benchwork.in',
  location: 'Dehradun, Uttarakhand',
  githubUrl: 'https://github.com/ananya-builds',
  leetcodeUrl: 'https://leetcode.com/u/ananya-fe',
  hackerrankUrl: 'https://hackerrank.com/ananya_verma',
  portfolioUrl: 'https://ananya-builds.netlify.app',
  bio: 'Self-taught frontend builder focused on responsive CSS Flexbox/Grid, fast React interfaces, and accessible forms that work smoothly on low-end Android phones.',
  skills: ['HTML & CSS', 'JavaScript', 'React', 'Responsive Flexbox', 'Tailwind CSS', 'REST APIs', 'Accessibility'],
  projects: [
    {
      title: 'Kisan Mandi Live Price Board',
      summary: 'Data-light mandi rate table with offline cache and Hindi toggle for slow 3G connections.',
      liveUrl: 'https://kisan-board.example.com',
      canExplain: true,
    },
    {
      title: 'Campus Bus Tracker UI',
      summary: 'Mobile-first route search and ETA card UI built with React and localStorage.',
      liveUrl: 'https://bus-ui.example.com',
      canExplain: true,
    },
  ],
  experience: '2-month freelance landing page redesign for a local bakery',
  completedCourses: 2,
  resumePoints: {
    projects: 10, // max 10
    skills: 4, // max 5
    internship: 2, // max 3
    courses: 2, // max 2
  },
  openToWork: true,
  preferredModes: ['Remote', 'Hybrid'],
  emailAlerts: true,
  eventReminders: true,
  weeklyDigest: true,
  lowDataMode: true,
};

export const OPPORTUNITIES = [
  {
    id: 'job-1',
    kind: 'job',
    title: 'Junior Frontend Developer (React & CSS)',
    company: 'The Painsparc Company',
    companyCode: 'PS',
    companyAccent: '#2554E8',
    location: 'Dehradun / Remote',
    workMode: 'Remote',
    experience: 'Fresher · 0–1 yr',
    salary: '₹6.5 – ₹9 LPA',
    posted: '2 hours ago',
    feedBucket: 'recommended',
    domain: 'Product Engineering',
    deadline: 'Jan 28, 2027',
    entryTestEnabled: true,
    passMark: 15,
    stagesCount: 4,
    blindHiring: true,
    degreeRequired: false,
    languages: ['English', 'हिंदी'],
    matchReason: 'Blind v1 featured role · Matches your Flexbox & React work',
    summary:
      'Build fast, responsive customer dashboards that feel crisp even on budget phones. Shortlisting is 100% blind: your college name and marks stay hidden until you accept an interview call.',
    responsibilities: [
      'Turn clean specs into responsive navbar, table, and dashboard layouts with Flexbox/Grid.',
      'Build instant client-side search, filter, and sorting flows in React.',
      'Keep page weight small and support both English and Hindi copy cleanly.',
    ],
    requirements: [
      'Working knowledge of HTML, CSS, JavaScript, and React fundamentals.',
      'Ability to explain your own code choices in a 3-minute live follow-up.',
      'No tier-1 college or minimum CGPA required — proof of work only.',
    ],
    benefits: ['Zero pedigree filter', 'Feedback even if not selected', 'Learning stipend ₹18,000/yr'],
    hiringSteps: [
      'Entry Test: 14 Qs · 25 min (25 → 20 marks)',
      'Task 2: Live Navbar + Blue Dashboard (30 min · 40 marks)',
      'Task 3: Customer Search with AI Helper (25 min · 30 marks)',
      'Live Follow-up: Explain your code (3 min · 10 marks)',
    ],
  },
  {
    id: 'job-2',
    kind: 'job',
    title: 'Frontend UI Engineer — Design Systems',
    company: 'Kaveri Pay',
    companyCode: 'KP',
    companyAccent: '#F96432',
    location: 'Bengaluru / Remote',
    workMode: 'Hybrid',
    experience: 'Fresher · 0–2 yrs',
    salary: '₹8 – ₹12 LPA',
    posted: '5 hours ago',
    feedBucket: 'recommended',
    domain: 'Fintech',
    deadline: 'Feb 05, 2027',
    entryTestEnabled: true,
    passMark: 15,
    stagesCount: 3,
    blindHiring: true,
    degreeRequired: false,
    languages: ['English', 'हिंदी'],
    matchReason: 'Blind scoring · No GitHub or college revealed before call',
    summary:
      'Craft accessible payment forms, responsive merchant navbars, and clean settlement tables used by small shop owners across tier-2 and tier-3 cities.',
    responsibilities: [
      'Ship WCAG-compliant button, modal, and filter components in React.',
      'Audit mobile layouts across 360px–412px Android screens.',
      'Collaborate with product mentors through structured code reviews.',
    ],
    requirements: [
      'Solid CSS responsive wrapping, state handling, and array filtering in JS.',
      'Clear prompting and verification mindset when using AI coding assistants.',
    ],
    benefits: ['₹25k home-office setup', '5-day work week', 'Guaranteed review feedback'],
    hiringSteps: [
      'Entry Test: 14 Qs · 25 min',
      'Real Task: Responsive merchant checkout bar (30 min)',
      'AI-Assisted Filter Task + Follow-up (28 min)',
    ],
  },
  {
    id: 'job-3',
    kind: 'job',
    title: 'Associate Frontend Developer (EdTech)',
    company: 'ShikshaFlow Labs',
    companyCode: 'SF',
    companyAccent: '#0EA874',
    location: 'Jaipur / Remote',
    workMode: 'Remote',
    experience: 'Fresher · 0–1 yr',
    salary: '₹5.5 – ₹8 LPA',
    posted: '1 day ago',
    feedBucket: 'ongoing',
    domain: 'EdTech',
    deadline: 'Feb 02, 2027',
    entryTestEnabled: false,
    passMark: null,
    stagesCount: 2,
    blindHiring: true,
    degreeRequired: false,
    languages: ['English', 'हिंदी'],
    summary:
      'Build low-data learning players and bilingual quiz screens for students preparing on slow mobile networks. Entry test is OFF for this role — other 80 marks are scaled to 100.',
    responsibilities: [
      'Implement PDF-first lightweight lesson cards and offline-friendly state.',
      'Maintain crisp typography and keyboard accessibility in quiz flows.',
    ],
    requirements: [
      'Comfort with semantic HTML, CSS responsive layouts, and basic React hooks.',
      'At least one working frontend project you can walk through.',
    ],
    benefits: ['100% remote', 'Zero entry-test barrier', 'Mentorship cohort'],
    hiringSteps: [
      'Task 2: Real frontend build task (scaled 50 marks)',
      'Task 3 + Follow-up: AI-assisted task & explanation (scaled 50 marks)',
    ],
  },
  {
    id: 'job-4',
    kind: 'job',
    title: 'Frontend Developer — Logistics Dashboard',
    company: 'VayuFreight',
    companyCode: 'VF',
    companyAccent: '#7C3AED',
    location: 'Pune',
    workMode: 'Hybrid',
    experience: '1–2 yrs',
    salary: '₹7.5 – ₹11 LPA',
    posted: '1 day ago',
    feedBucket: 'ongoing',
    domain: 'Logistics',
    deadline: 'Feb 14, 2027',
    entryTestEnabled: true,
    passMark: 15,
    stagesCount: 3,
    blindHiring: true,
    degreeRequired: false,
    languages: ['English', 'हिंदी'],
    summary:
      'Help fleet operators track shipments quickly through snappy React tables, color-coded status filters, and responsive route cards.',
    responsibilities: [
      'Build filterable shipment tables with instant search and empty states.',
      'Keep CSS clean, reusable, and mobile-wrapped without horizontal overflow.',
    ],
    requirements: [
      'Strong JS array methods (filter, map, reduce) and React state basics.',
      'Attention to readable code and edge cases.',
    ],
    benefits: ['Relocation grant', 'Health insurance', 'Quarterly build bonus'],
    hiringSteps: [
      'Entry Test (25 min)',
      'Practical UI Compiler Task (30 min)',
      'Live Code Explanation (3 min)',
    ],
  },
  {
    id: 'int-1',
    kind: 'internship',
    title: 'Frontend Developer Intern — Blind Cohort',
    company: 'The Painsparc Company',
    companyCode: 'PS',
    companyAccent: '#2554E8',
    location: 'Remote (India)',
    workMode: 'Remote',
    experience: 'Students / 2027 Grads',
    salary: '₹22,000 / mo',
    posted: '3 hours ago',
    feedBucket: 'recommended',
    domain: 'Product Engineering',
    duration: '12 weeks · PPO track',
    deadline: 'Feb 01, 2027',
    entryTestEnabled: true,
    passMark: 15,
    stagesCount: 3,
    blindHiring: true,
    degreeRequired: false,
    languages: ['English', 'हिंदी'],
    matchReason: 'Built for unranked-college & tier-2 builders · PPO pathway',
    summary:
      'Ship real UI components alongside senior mentors with zero college-brand screening. Earn a pre-placement offer based on what you deliver in 12 weeks.',
    responsibilities: [
      'Improve responsive navigation, theme colors, and filter widgets in React.',
      'Write concise PR notes explaining your layout decisions.',
    ],
    requirements: [
      'Students or recent graduates from any college or branch.',
      'Familiarity with HTML, CSS Flexbox, JavaScript, and React basics.',
    ],
    benefits: ['₹22k monthly stipend', 'Internet reimbursement', 'Pre-placement offer track'],
    hiringSteps: [
      'Entry Test (14 Qs · 25 min)',
      'Mini UI Build Task (30 min)',
      'Follow-up explanation + PPO interview',
    ],
  },
  {
    id: 'int-2',
    kind: 'internship',
    title: 'UI Engineering Intern (Bilingual Web)',
    company: 'Swar Health',
    companyCode: 'SH',
    companyAccent: '#0EA874',
    location: 'Indore / Hybrid',
    workMode: 'Hybrid',
    experience: 'Students / Grads',
    salary: '₹18,000 / mo',
    posted: '1 day ago',
    feedBucket: 'ongoing',
    domain: 'Healthcare',
    duration: '10 weeks · Summer 2027',
    deadline: 'Feb 15, 2027',
    entryTestEnabled: false,
    passMark: null,
    stagesCount: 2,
    blindHiring: true,
    degreeRequired: false,
    languages: ['English', 'हिंदी'],
    summary:
      'Design simple clinic booking forms that render cleanly in both English and Hindi on entry-level smartphones.',
    responsibilities: [
      'Polish mobile touch targets, font legibility, and form validation.',
      'Work with real clinic feedback to reduce drop-offs.',
    ],
    requirements: [
      'Basic HTML, CSS, and JavaScript comfort.',
      'Empathy for slow-network and first-time smartphone users.',
    ],
    benefits: ['Mentor pairing', 'Certificate + PPO review', 'Data stipend'],
    hiringSteps: [
      'Real UI Task (scaled 50%)',
      'Live AI-assisted + explanation round',
    ],
  },
  {
    id: 'int-3',
    kind: 'internship',
    title: 'React & Accessibility Intern',
    company: 'Nirmaan Cloud',
    companyCode: 'NC',
    companyAccent: '#F59E0B',
    location: 'Remote',
    workMode: 'Remote',
    experience: 'Students / Grads',
    salary: '₹20,000 / mo',
    posted: '2 days ago',
    feedBucket: 'ongoing',
    domain: 'Developer Tools',
    duration: '8 weeks · Spring 2027',
    deadline: 'Feb 20, 2027',
    entryTestEnabled: true,
    passMark: 15,
    stagesCount: 3,
    blindHiring: true,
    degreeRequired: false,
    languages: ['English', 'हिंदी'],
    summary:
      'Help audit keyboard navigation, color contrast, and responsive wrapping across our developer billing portal.',
    responsibilities: [
      'Fix tab order, ARIA labels, and mobile wrapping bugs.',
      'Verify fixes in both light and dark workspaces.',
    ],
    requirements: [
      'Curiosity about accessible HTML and clean CSS.',
      'Ability to read and debug small React snippets.',
    ],
    benefits: ['Flexible college-exam schedule', 'Direct founder feedback', 'PPO chance'],
    hiringSteps: [
      'Entry Test (25 min)',
      'Task 2: Fix Navbar + Accessibility',
      '3-min Follow-up chat',
    ],
  },
];

export const UPCOMING_EVENTS = [
  {
    id: 'evt-1',
    title: 'Incursion 2027 · Blind Frontend Sprint',
    host: 'GDG DIT × The Painsparc Company',
    date: 'Jan 18, 2027',
    time: '10:00 – 17:00 IST',
    format: 'Hybrid',
    location: 'Dehradun Campus & Online',
    category: 'Hackathon',
    attendees: 412,
    image: ASSETS.eventHackathon,
    description:
      'Our flagship Proof Over Pedigree sprint (FH-4). Build responsive, accessible frontend interfaces in real time—judges review live builds strictly by Blind ID with zero college tags visible.',
    highlights: [
      'Anonymous rubric judging by engineers across 5 hiring teams',
      'Hindi & English mentor helpdesks all day',
      '₹1,50,000 prize pool + fast-track interview calls',
    ],
  },
  {
    id: 'evt-2',
    title: 'Tier-2 Builders Portfolio & Task Clinic',
    host: 'HunarX Guild',
    date: 'Jan 26, 2027',
    time: '14:00 – 17:30 IST',
    format: 'Virtual',
    location: 'Low-data Live Stream',
    category: 'Workshop',
    attendees: 285,
    image: ASSETS.eventDesignSummit,
    description:
      'Hands-on walkthrough of our exact Frontend Entry Test, how Task 3 scores AI prompting and debugging, and how to explain your own code calmly in 3 minutes.',
    highlights: [
      'Live demo of Task 2 navbar wrapping fix',
      'How to spot subtle AI bugs before submitting',
      'Free downloadable PDF cheat-sheets',
    ],
  },
  {
    id: 'evt-3',
    title: 'Direct Blind Interview Day (Frontend v1)',
    host: 'Kaveri Pay & Partners',
    date: 'Feb 04, 2027',
    time: '11:00 – 16:00 IST',
    format: 'Virtual',
    location: 'Blind ID Breakout Rooms',
    category: 'Hiring Day',
    attendees: 530,
    image: ASSETS.eventCareerForum,
    description:
      'Five verified employers meet top shortlisted Blind IDs from our January frontend cohort. Personal details are shared only after you accept the call invitation.',
    highlights: [
      'Guaranteed written feedback for every participant',
      'Resume points unlocked only after task scoring',
      'Direct PPO and full-time frontend offers',
    ],
  },
];

export const COMPANY_OFFERS = [
  {
    id: 'off-1',
    company: 'The Painsparc Company',
    companyCode: 'PS',
    companyAccent: '#2554E8',
    programTitle: 'Proof Over Pedigree · Frontend Cohort 2027',
    headlineOffer: 'Zero college filter · Guaranteed feedback + ₹18k learning stipend',
    compensationRange: '₹6.5 – ₹9 LPA + PPO track',
    location: 'Dehradun / Remote',
    openRoles: 5,
    closingDate: 'Jan 28',
    perks: ['Blind ID shortlist', 'Hindi & English exams', 'Human flag review'],
    description:
      'Flagship employer sponsor for FH-4. Every applicant starts equal with a blind entry test and two real frontend tasks.',
  },
  {
    id: 'off-2',
    company: 'Kaveri Pay',
    companyCode: 'KP',
    companyAccent: '#F96432',
    programTitle: 'Merit-First UI Builders Program',
    headlineOffer: '2-day blind review SLA with ₹25k workstation grant',
    compensationRange: '₹8 – ₹12 LPA',
    location: 'Bengaluru / Hybrid',
    openRoles: 4,
    closingDate: 'Feb 05',
    perks: ['No CGPA cutoff', 'Practical code rubric', 'Direct engineer review'],
    description:
      'Skip generic DSA trivia and prove your frontend craft on responsive merchant flows.',
  },
  {
    id: 'off-3',
    company: 'ShikshaFlow Labs',
    companyCode: 'SF',
    companyAccent: '#0EA874',
    programTitle: 'Low-Bandwidth Web Engineering Track',
    headlineOffer: 'Entry test OFF — go straight to real task (80 scaled to 100)',
    compensationRange: '₹5.5 – ₹8 LPA',
    location: 'Remote (India)',
    openRoles: 3,
    closingDate: 'Feb 02',
    perks: ['100% remote', 'PDF-first product mission', 'Flexible hours'],
    description:
      'Ideal for builders who shine when building fast, light web pages for students on slower internet.',
  },
  {
    id: 'off-4',
    company: 'Nirmaan Cloud',
    companyCode: 'NC',
    companyAccent: '#7C3AED',
    programTitle: 'Tier-2 City Campus Bridge Fellowship',
    headlineOffer: 'Paid 8-week remote internship with fast-track full-time conversion',
    compensationRange: '₹20,000 / mo → ₹7.5 LPA',
    location: 'Remote',
    openRoles: 4,
    closingDate: 'Feb 20',
    perks: ['Exam-friendly schedule', 'Dedicated senior buddy', 'Portfolio feedback'],
    description:
      'Created specifically to surface top frontend graduates outside metro-city placement cells.',
  },
];

export const COMPETITIONS = [
  {
    id: 'cmp-1',
    title: 'Fix-It-Fast Responsive Navbar Cup',
    host: 'HunarX × GDG DIT',
    prizePool: '₹50,000',
    deadline: 'Jan 31, 2027',
    teamSize: 'Solo / Duo',
    difficulty: 'Open',
    participants: 1240,
    track: 'Frontend & CSS',
    description:
      'Turn a broken desktop-only navbar into a crisp responsive bar that wraps neatly on 360px phones and clears WCAG AA contrast—judged strictly blind.',
    deliverables: ['Live responsive preview', 'Clean CSS explanation', 'Mobile screenshot check'],
  },
  {
    id: 'cmp-2',
    title: 'AI-Pair Customer Search Challenge',
    host: 'Kaveri Pay',
    prizePool: '₹40,000',
    deadline: 'Feb 14, 2027',
    teamSize: 'Solo',
    difficulty: 'Beginner-friendly',
    participants: 865,
    track: 'AI-Assisted Dev',
    description:
      'Use an AI helper to build a live customer filter box—points reward clear prompting and catching subtle AI bugs (like case-sensitivity or mutation issues)!',
    deliverables: ['Working filter box', 'Prompt & correction log', '2-line code summary'],
  },
  {
    id: 'cmp-3',
    title: '3G Speed Champion · Light Portfolio Sprint',
    host: 'ShikshaFlow Labs',
    prizePool: '₹35,000',
    deadline: 'Feb 24, 2027',
    teamSize: '1–2 members',
    difficulty: 'Intermediate',
    participants: 492,
    track: 'Web Performance',
    description:
      'Build a student learning hub page under 150 KB total weight that loads cleanly in Hindi and English on slow mobile networks.',
    deliverables: ['HTML/CSS/JS bundle', 'Lighthouse report', 'Accessibility notes'],
  },
  {
    id: 'cmp-4',
    title: 'Zero-Bias Hiring Rubric Design Jam',
    host: 'The Painsparc Company',
    prizePool: '₹25,000',
    deadline: 'Mar 06, 2027',
    teamSize: '1–3 members',
    difficulty: 'Open',
    participants: 610,
    track: 'Product & Fairness',
    description:
      'Design a transparent 100-mark practical test rubric for non-IT or junior frontend roles that works equally well in Hindi and English.',
    deliverables: ['1-page rubric table', 'Sample fair task', 'Bias check checklist'],
  },
];

// Exact Entry Test structure from PDF: 14 questions, 25 minutes total, 25 marks (converted to 20)
export const ENTRY_TEST_SECTIONS = [
  { id: 'aptitude', labelEn: 'Aptitude (Role-matched)', labelHi: 'अभियोग्यता (रोल-आधारित)', questions: 5, timeMin: 5, marks: 5, perQSec: 60 },
  { id: 'output', labelEn: 'Predict the Output', labelHi: 'आउटपुट बताएं', questions: 5, timeMin: 5, marks: 5, perQSec: 60 },
  { id: 'mistake', labelEn: 'Find the Mistake', labelHi: 'गलती ढूंढें', questions: 2, timeMin: 5, marks: 5, perQSec: 150 },
  { id: 'task', labelEn: 'Small Task', labelHi: 'छोटा टास्क', questions: 1, timeMin: 7, marks: 7, perQSec: 420 },
  { id: 'explain', labelEn: 'Explain Your Answer', labelHi: 'अपना उत्तर समझाएं', questions: 1, timeMin: 3, marks: 3, perQSec: 180 },
];

export const ENTRY_TEST_QUESTIONS = [
  // 5 Aptitude (1 mark, 60s each)
  {
    id: 'q1',
    section: 'aptitude',
    marks: 1,
    timerSec: 60,
    promptEn: 'A navbar has 5 links, each 90px wide with 16px gaps. Will they fit in one row on a 360px phone screen without wrapping?',
    promptHi: 'एक नैवबार में 5 लिंक हैं, हर लिंक 90px चौड़ा है और बीच में 16px गैप है। क्या वे 360px फ़ोन स्क्रीन पर एक ही लाइन में आएँगे?',
    options: [
      'No — total width is 514px, so it overflows unless wrapped',
      'Yes — browsers shrink text automatically to fit 360px',
      'Yes — 5 × 90px is 350px',
      'Only if background color is white',
    ],
    answerIndex: 0,
    skill: 'Responsive Flexbox',
  },
  {
    id: 'q2',
    section: 'aptitude',
    marks: 1,
    timerSec: 60,
    promptEn: 'A student on a slow 3G phone opens a learning page. Which asset should load FIRST?',
    promptHi: 'धीमे 3G फ़ोन पर एक स्टूडेंट लर्निंग पेज खोलता है। कौन-सी चीज़ सबसे पहले लोड होनी चाहिए?',
    options: [
      'Text notes and lightweight PDF summary',
      '4K autoplay hero background video',
      'Three heavy animation libraries',
      'Uncompressed 8 MB PNG banner',
    ],
    answerIndex: 0,
    skill: 'Performance',
  },
  {
    id: 'q3',
    section: 'aptitude',
    marks: 1,
    timerSec: 60,
    promptEn: 'If a button has dark blue text (#1B2559) on a pale white card (#FFFFFF), what does that achieve?',
    promptHi: 'अगर सफ़ेद कार्ड (#FFFFFF) पर गहरा नीला टेक्स्ट (#1B2559) हो, तो इससे क्या लाभ होता है?',
    options: [
      'High contrast & easy readability for all users',
      'Lower contrast that hides the label',
      'Breaks mobile viewport scaling',
      'Prevents JavaScript click events',
    ],
    answerIndex: 0,
    skill: 'Accessibility',
  },
  {
    id: 'q4',
    section: 'aptitude',
    marks: 1,
    timerSec: 60,
    promptEn: 'A company turns the Entry Test OFF. How are the remaining 80 marks of the final test treated?',
    promptHi: 'यदि कंपनी एंट्री टेस्ट बंद रखती है, तो बाकी 80 अंकों का क्या होता है?',
    options: [
      'Scaled fairly to 100 marks so comparisons stay consistent',
      'Ignored completely and replaced by college tier',
      'Converted into CGPA points',
      'Students cannot apply at all',
    ],
    answerIndex: 0,
    skill: 'Fair Scoring',
  },
  {
    id: 'q5',
    section: 'aptitude',
    marks: 1,
    timerSec: 60,
    promptEn: 'You need to filter 200 customer names as the user types in a search box. Which approach is best?',
    promptHi: 'यूज़र के टाइप करते ही 200 ग्राहकों के नाम फ़िल्टर करने हैं। सबसे सही तरीका कौन-सा है?',
    options: [
      'Lowercase both the query and customer name with .includes()',
      'Use exact === matching only',
      'Reload the full browser window on every keystroke',
      'Hide customers with CSS display: none manually by ID',
    ],
    answerIndex: 0,
    skill: 'JavaScript',
  },
  // 5 Output Prediction (1 mark, 60s each)
  {
    id: 'q6',
    section: 'output',
    marks: 1,
    timerSec: 60,
    code: `const names = ['Asha', 'Rohan', 'Meera'];
const res = names.filter(n => n.toLowerCase().includes('a')).length;
console.log(res);`,
    promptEn: 'What gets logged to the console?',
    promptHi: 'कंसोल में क्या प्रिंट होगा?',
    options: ['3', '2', '1', '0'],
    answerIndex: 0,
    skill: 'JavaScript',
  },
  {
    id: 'q7',
    section: 'output',
    marks: 1,
    timerSec: 60,
    code: `.nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}`,
    promptEn: 'What happens when the container becomes narrower than all links combined?',
    promptHi: 'जब कंटेनर सभी लिंक की कुल चौड़ाई से छोटा हो जाता है तो क्या होता है?',
    options: [
      'Extra links wrap smoothly onto the next row',
      'Links disappear completely',
      'The browser crashes',
      'All links stack vertically even on desktop',
    ],
    answerIndex: 0,
    skill: 'Responsive Flexbox',
  },
  {
    id: 'q8',
    section: 'output',
    marks: 1,
    timerSec: 60,
    code: `const score = 14;
const status = score >= 15 ? 'Pass' : score >= 13 ? 'Human Review' : 'Learn';
console.log(status);`,
    promptEn: 'Predict the output of status.',
    promptHi: 'status का आउटपुट क्या होगा?',
    options: ['Human Review', 'Pass', 'Learn', 'undefined'],
    answerIndex: 0,
    skill: 'JavaScript',
  },
  {
    id: 'q9',
    section: 'output',
    marks: 1,
    timerSec: 60,
    code: `const [count, setCount] = useState(0);
// User clicks button once:
setCount(count + 1);
setCount(count + 1);`,
    promptEn: 'In React, what will count render as after that single click?',
    promptHi: 'React में एक क्लिक के बाद count का मान क्या दिखेगा?',
    options: ['1 (same snapshot of count in both calls)', '2', '0', 'NaN'],
    answerIndex: 0,
    skill: 'React',
  },
  {
    id: 'q10',
    section: 'output',
    marks: 1,
    timerSec: 60,
    code: `const items = [10, 20, 30];
const total = items.reduce((sum, n) => sum + n, 0);
console.log(total);`,
    promptEn: 'What is logged?',
    promptHi: 'क्या लॉग होगा?',
    options: ['60', '30', '102030', '0'],
    answerIndex: 0,
    skill: 'JavaScript',
  },
  // 2 Find the Mistake (2.5 marks each, 150s each)
  {
    id: 'q11',
    section: 'mistake',
    marks: 2.5,
    timerSec: 150,
    code: `function CustomerList({ list, query }) {
  const filtered = list.filter(c => c.name.includes(query));
  return filtered.map(c => <li>{c.name}</li>);
}`,
    promptEn: 'Pick the BIGGEST real-world bug in this search component.',
    promptHi: 'इस सर्च कंपोनेंट में सबसे बड़ी गलती चुनें।',
    options: [
      'Case-sensitive filter AND missing React key prop on <li>',
      'Missing semicolon after return',
      'Function name must be lowercase',
      'filter() cannot run on arrays',
    ],
    answerIndex: 0,
    skill: 'React',
  },
  {
    id: 'q12',
    section: 'mistake',
    marks: 2.5,
    timerSec: 150,
    code: `.topbar {
  display: flex;
  width: 1200px;
  overflow: hidden;
}`,
    promptEn: 'Why does this navbar break on a 360px phone screen?',
    promptHi: 'यह नैवबार 360px फ़ोन स्क्रीन पर क्यों टूटता है?',
    options: [
      'Fixed width: 1200px + overflow: hidden cuts off links instead of wrapping',
      'display: flex is not supported on mobile',
      'Class names cannot be called .topbar',
      'It needs margin: 100px',
    ],
    answerIndex: 0,
    skill: 'Responsive Flexbox',
  },
  // 1 Small Task (7 marks, 7 min)
  {
    id: 'q13',
    section: 'task',
    type: 'text',
    marks: 7,
    timerSec: 420,
    promptEn: 'Write the minimal CSS rules to make `.nav-links` display links in one row on desktop, keep a 12px gap, and wrap cleanly on narrow phone screens.',
    promptHi: '`.nav-links` को डेस्कटॉप पर एक लाइन में रखने, 12px गैप देने और छोटे फ़ोन पर अगली लाइन में रैप करने के लिए न्यूनतम CSS लिखें।',
    placeholder: `.nav-links {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 12px;\n}`,
    keywords: ['flex', 'wrap', 'gap'],
    skill: 'Responsive Flexbox',
  },
  // 1 Explain Your Answer (3 marks, 3 min)
  {
    id: 'q14',
    section: 'explain',
    type: 'text',
    marks: 3,
    timerSec: 180,
    promptEn: 'In plain words (English or Hindi), explain why we convert both the search query and customer name to lowercase before filtering.',
    promptHi: 'सरल शब्दों में (अंग्रेज़ी या हिंदी में) समझाएँ कि फ़िल्टर करने से पहले सर्च क्वेरी और ग्राहक के नाम दोनों को lowercase में क्यों बदलते हैं।',
    placeholder: 'So typing "asha" still matches "Asha" regardless of capital letters...',
    keywords: ['case', 'capital', 'match', 'small', 'letter', 'uppercase', 'सही', 'छोटे', 'बड़े'],
    skill: 'JavaScript',
  },
];

// Free, data-light learning modules (PDFs & text first, per PDF)
export const LEARNING_MODULES = [
  {
    id: 'mod-1',
    skill: 'Responsive Flexbox',
    title: 'Flexbox & Wrapping Cheat Sheet (Mobile-First)',
    type: 'PDF Note',
    dataSize: '180 KB · Instant',
    duration: '6 min read',
    language: 'English + हिंदी',
    summary: 'How display: flex, flex-wrap: wrap, and gap keep navbars clean on 360px Android screens.',
    content: [
      'Use `display: flex; align-items: center; gap: 12px;` to place navbar links neatly in a single row on desktop.',
      'Add `flex-wrap: wrap;` so when the screen narrows (like a 360px phone), extra links jump politely to the next row instead of overflowing or getting clipped.',
      'Never set a fixed pixel width like `width: 1200px;` on a navbar. Use `width: 100%; max-width: 1200px;` instead.',
    ],
    freeLink: 'https://developer.mozilla.org/en-US/docs/Web/CSS/flex-wrap',
  },
  {
    id: 'mod-2',
    skill: 'JavaScript',
    title: 'Case-Insensitive Search & Filter Guide',
    type: 'Text Note',
    dataSize: '42 KB · Zero video data',
    duration: '5 min read',
    language: 'English + हिंदी',
    summary: 'Master .trim(), .toLowerCase(), and .includes() to build rock-solid search boxes without bugs.',
    content: [
      'Always clean user input with `query.trim().toLowerCase()` so accidental spaces or capital letters never hide matching customers.',
      'Never mutate the original array inside a search function — `.filter()` safely returns a fresh copy every time.',
      'Show a friendly empty-state message ("No customers matched") when `.length === 0`.',
    ],
    freeLink: 'https://javascript.info/array-methods',
  },
  {
    id: 'mod-3',
    skill: 'React',
    title: 'React State & Key Props Made Simple',
    type: 'PDF Note',
    dataSize: '210 KB · Instant',
    duration: '8 min read',
    language: 'English + हिंदी',
    summary: 'Avoid stale state updates, missing keys, and extra re-renders in everyday UI lists.',
    content: [
      'When updating state based on the previous value, use functional updates: `setCount(prev => prev + 1)`.',
      'Always pass a unique, stable `key={item.id}` when rendering lists with `.map()` so React tracks items properly.',
      'Keep derived filtered lists computed directly from state instead of duplicating them inside `useState`.',
    ],
    freeLink: 'https://react.dev/learn/rendering-lists',
  },
  {
    id: 'mod-4',
    skill: 'Accessibility',
    title: 'Readable Colors, Contrast & Keyboard Flow',
    type: 'Free Course',
    dataSize: 'Light text + optional video',
    duration: '10 min',
    language: 'English',
    summary: 'Why indigo ink beats harsh black and how focus rings help keyboard and mobile users.',
    content: [
      'Keep normal text contrast at least 4.5:1 against its background for sunny outdoor phone screens.',
      'Use `<button>` for actions and `<input>` with clear `<label>` text for search boxes.',
    ],
    freeLink: 'https://web.dev/learn/accessibility',
  },
  {
    id: 'mod-5',
    skill: 'Performance',
    title: 'Building for Slow Internet & Budget Phones (Hindi/En)',
    type: 'YouTube Video',
    dataSize: 'Optional · Read PDF above first',
    duration: '9 min video',
    language: 'हिंदी',
    summary: 'Practical checklist for lightweight pages, auto-saved exam progress, and graceful reconnects.',
    content: [
      'Load text and structure first; lazy-load heavy videos or photos so students never lose data.',
      'Save exam answers automatically to localStorage every second so a network drop never wastes an attempt.',
    ],
    freeLink: 'https://www.youtube.com/results?search_query=web+performance+hindi+frontend',
  },
];

// The 3 required demo candidates from PDF (+ 1 borderline entry test case for Human Reviewer)
export const DEMO_CANDIDATES = [
  {
    id: 'C-104',
    demoTag: 'Candidate A',
    blindLabel: 'Unranked college · Strong work',
    revealedIdentity: {
      name: 'Ananya Verma',
      college: 'Dehradun Institute of Applied Tech (Unranked)',
      marks: '7.4 CGPA',
      github: 'github.com/ananya-builds',
      leetcode: 'leetcode.com/u/ananya-fe',
      email: 'ananya.verma@benchwork.in',
      phone: '+91 98765 41024',
    },
    collegeTier: 'Unranked / Tier-3',
    language: 'English + हिंदी',
    scores: {
      entryTest25: 22,
      entryConverted20: 18,
      task2Real40: 36,
      task2Split: { works: 19, phoneFit: 9, cleanCode: 8 },
      task3AI30: 27,
      task3Split: { clearPrompts: 7, checkingAI: 11, finalResult: 9 },
      followUp10: 10,
      total100: 91,
      resumePoints20: 18,
    },
    reasonToShortlist: 'Navbar wraps seamlessly on 360px, caught buggy case-sensitive AI snippet immediately, crisp explanation of flex-wrap.',
    flags: [],
    status: 'shortlisted',
    resumeRank: 3, // Ranked LAST in assumed pedigree-based simulation!
    blindRank: 1,
    interviewCallStatus: 'pending_accept', // none | pending_accept | accepted | declined
  },
  {
    id: 'C-109',
    demoTag: 'Candidate B',
    blindLabel: 'Well-known college · Weak work',
    revealedIdentity: {
      name: 'Rohan Malhotra',
      college: 'Premier National Tech Institute (Tier-1)',
      marks: '9.2 CGPA',
      github: 'github.com/rohan-tier1',
      leetcode: 'leetcode.com/u/rohan92',
      email: 'rohan.m@benchwork.in',
      phone: '+91 98110 77812',
    },
    collegeTier: 'Tier-1 Famous',
    language: 'English',
    scores: {
      entryTest25: 14,
      entryConverted20: 11,
      task2Real40: 18,
      task2Split: { works: 10, phoneFit: 3, cleanCode: 5 },
      task3AI30: 16,
      task3Split: { clearPrompts: 5, checkingAI: 5, finalResult: 6 },
      followUp10: 7,
      total100: 52,
      resumePoints20: 14,
    },
    reasonToShortlist: 'Navbar fixed at 1100px overflows mobile screen; pasted AI search without fixing case sensitivity or keys.',
    flags: [],
    status: 'not_shortlisted',
    resumeRank: 1, // Ranked FIRST in assumed pedigree-based simulation!
    blindRank: 3,
    interviewCallStatus: 'none',
  },
  {
    id: 'C-117',
    demoTag: 'Candidate C',
    blindLabel: 'Suspicious evidence · Human review',
    revealedIdentity: {
      name: 'Karan Singh',
      college: 'State Engineering College (Tier-2)',
      marks: '8.3 CGPA',
      github: 'github.com/karan-ui',
      leetcode: 'leetcode.com/u/karan83',
      email: 'karan.s@benchwork.in',
      phone: '+91 97123 65409',
    },
    collegeTier: 'Tier-2',
    language: 'हिंदी',
    scores: {
      entryTest25: 19,
      entryConverted20: 15,
      task2Real40: 32,
      task2Split: { works: 17, phoneFit: 8, cleanCode: 7 },
      task3AI30: 23,
      task3Split: { clearPrompts: 6, checkingAI: 9, finalResult: 8 },
      followUp10: 8,
      total100: 78,
      resumePoints20: 13,
    },
    reasonToShortlist: 'Good final code quality, held for human reviewer because of 2 tab switches & large paste event.',
    flags: [
      { id: 'f1', type: 'Tab switch', severity: 'high', time: '06:14', detail: 'Left exam tab twice (warning shown first, then flagged).' },
      { id: 'f2', type: 'Large code paste', severity: 'medium', time: '11:42', detail: '48 lines pasted in a single event inside Task 2 editor.' },
      { id: 'f3', type: 'Fast finish signal', severity: 'low', time: '14:05', detail: 'Completed Task 2 in 14 min (median 26 min). Signal only, not proof.' },
    ],
    studentExplanation: 'My laptop browser refreshed when Wi-Fi blinked on Task 2, so I pasted my own CSS back from Notepad. Happy to edit the navbar live!',
    status: 'flagged_review',
    resumeRank: 2,
    blindRank: 2,
    interviewCallStatus: 'none',
  },
];

export const BORDERLINE_ENTRY_CASES = [
  {
    id: 'C-122',
    role: 'Junior Frontend Developer',
    score25: 14,
    aiNote: 'Meaning partly right on Q14 (explain lowercase search). Close score (13–14) routed automatically to human reviewer.',
    studentAnswer: 'Chhote bade letter ki problem na ho isliye dono ko same case me check karte hain taki customer jaldi mil jaye.',
    language: 'हिंदी (Hinglish)',
    decision: 'pending', // pending | pass | learn
  },
  {
    id: 'C-129',
    role: 'Frontend UI Engineer',
    score25: 13,
    aiNote: 'Close score (13/25). Small task CSS used display: flex and gap, omitted flex-wrap keyword.',
    studentAnswer: 'flex-direction row lagaya hai aur media query se phone pe column kar diya.',
    language: 'हिंदी',
    decision: 'pending',
  },
];

export const INITIAL_NOTIFICATIONS = [
  {
    id: 'n-1',
    title: 'Interview call from The Painsparc Company (ID: C-104)',
    detail: 'Accept the call to reveal your details and unlock your interview slot.',
    time: '12m ago',
    read: false,
    targetView: 'applications',
  },
  {
    id: 'n-2',
    title: 'Entry Test available — Frontend Developer v1',
    detail: '14 questions · 25 min · 3 attempts max. Camera + tab warnings enabled.',
    time: '2h ago',
    read: false,
    targetView: 'entry-test',
  },
  {
    id: 'n-3',
    title: 'Free Hindi + English Flexbox PDF ready',
    detail: 'Data-light notes (180 KB) added under Learn Free.',
    time: '5h ago',
    read: true,
    targetView: 'learning',
  },
];

export const INITIAL_APPLICATIONS = [
  {
    opportunityId: 'job-1',
    blindId: 'C-104',
    status: 'Interview Call',
    appliedDate: 'Dec 20, 2026',
    nextStep: 'Blind ID C-104 shortlisted — accept call to reveal identity',
    score100: 91,
    identityRevealed: false,
  },
  {
    opportunityId: 'int-1',
    blindId: 'C-104',
    status: 'Final Test',
    appliedDate: 'Dec 22, 2026',
    nextStep: 'Complete Task 2 & Task 3 in Final Test Lab',
    score100: null,
    identityRevealed: false,
  },
  {
    opportunityId: 'job-3',
    blindId: 'C-104',
    status: 'Applied',
    appliedDate: 'Dec 23, 2026',
    nextStep: 'Entry test OFF — awaiting Task 2 invite (80 scaled to 100)',
    score100: null,
    identityRevealed: false,
  },
];

export const INITIAL_MESSAGES = [
  {
    id: 'msg-1',
    sender: 'Hiring Team · Blind Thread',
    role: 'Calling Candidate ID: C-104',
    company: 'The Painsparc Company',
    companyCode: 'PS',
    companyAccent: '#2554E8',
    unread: true,
    messages: [
      {
        id: 'm1',
        author: 'recruiter',
        text: 'Hello C-104! Your blind frontend score (91/100) stood out — especially how cleanly your navbar wrapped and how you caught the case-sensitive AI bug.',
        time: 'Dec 23 · 10:14 AM',
      },
      {
        id: 'm2',
        author: 'recruiter',
        text: 'We have NOT seen your name, college, or GitHub yet. Accept the interview call under Applications to reveal your details and pick a slot!',
        time: 'Dec 23 · 10:15 AM',
      },
    ],
  },
  {
    id: 'msg-2',
    sender: 'Integrity Reviewer Desk',
    role: 'Human Fairness Support',
    company: 'HunarX Trust',
    companyCode: 'BT',
    companyAccent: '#0EA874',
    unread: false,
    messages: [
      {
        id: 'm3',
        author: 'recruiter',
        text: 'Remember: if your internet or camera drops during an exam, it does NOT use up an attempt. You can also appeal any borderline score (13–14).',
        time: 'Dec 20 · 3:40 PM',
      },
    ],
  },
];

export const HIRING_SAMPLES = [
  {
    id: 'smp-1',
    title: 'Task 2 Sample: Responsive Navbar + Blue Dashboard',
    company: 'The Painsparc Company',
    roleTrack: 'Frontend Developer (40 marks)',
    estimatedTime: '30 min',
    difficulty: 'Core Task',
    format: 'Built-in Compiler',
    prompt:
      'Show the navbar links in one row on desktop, wrap them cleanly on small phone screens, and change the dashboard colour accent to cobalt blue.',
    evaluationCriteria: [
      'Works correctly on desktop (20 marks)',
      'Fits a phone screen with flex-wrap (10 marks)',
      'Clean, readable HTML/CSS code (10 marks)',
    ],
    starterHint:
      'Add display: flex; flex-wrap: wrap; gap: 12px; to the nav container and update the dashboard background to #2554E8.',
    sampleCode: `.navbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
.dashboard-header {
  background: #2554E8;
  color: #FFFFFF;
}`,
  },
  {
    id: 'smp-2',
    title: 'Task 3 Sample: Customer Search with AI Helper',
    company: 'Kaveri Pay',
    roleTrack: 'Frontend Developer (30 marks)',
    estimatedTime: '25 min',
    difficulty: 'AI-Assisted',
    format: 'AI Pair Task',
    prompt:
      'Add a search box that filters customers by name using the built-in AI helper. Points reward clear prompting AND checking/correcting the AI output.',
    evaluationCriteria: [
      'Clear, specific questions to the AI (8 marks)',
      'Checking and correcting the AI bugs (12 marks)',
      'Working final search result (10 marks)',
    ],
    starterHint:
      'Watch out for AI forgetting `.toLowerCase()` or `.trim()` or skipping empty-state handling when zero customers match.',
    sampleCode: `const q = search.trim().toLowerCase();
const matches = customers.filter((c) =>
  c.name.toLowerCase().includes(q)
);`,
  },
  {
    id: 'smp-3',
    title: 'Follow-up Sample: Explain Your Own Code',
    company: 'HunarX Guild',
    roleTrack: 'All Frontend Roles (10 marks)',
    estimatedTime: '3 min',
    difficulty: 'Live Check',
    format: 'Follow-up Q&A',
    prompt:
      'After submitting, answer a short question like "What does flex-wrap do?" or make a tiny change to your own code to prove understanding.',
    evaluationCriteria: [
      'Explains the real behavior in your own words (English or Hindi)',
      'No rote memorization required — AI scores meaning, not grammar',
    ],
    starterHint:
      'Say clearly: flex-wrap lets items move onto the next line on smaller screens so nothing overflows horizontally.',
  },
];

export const TECH_BRIEFS = [
  {
    id: 'tb-1',
    title: 'Why Work-First Blind Hiring Beats College-Tag Filters',
    category: 'Fairness & Hiring',
    author: 'Proof Over Pedigree Team',
    published: 'Dec 21, 2026',
    readTime: '4 min read',
    image: ASSETS.techBriefSystems,
    excerpt:
      'How hiding name, college, marks, and GitHub links until interview acceptance surfaces high-skill graduates from tier-2 and unranked colleges.',
    body: [
      'Traditional resume shortlists often eliminate strong developers purely because their college is unfamiliar to recruiters. Yet frontend craft—wrapping a navbar on a 360px phone, debugging a search filter, or guiding an AI assistant—shows up immediately in a 30-minute task.',
      'By delaying identity reveal until the student accepts an interview call by Blind ID (like C-104), companies make calm, evidence-backed decisions.',
    ],
    keyTakeaways: [
      'Zero points for name, college, marks, age, or gender.',
      'Resume points (out of 20) unlock only AFTER the test is scored.',
      'Human reviewers inspect every flagged or borderline (13–14) case.',
    ],
    relatedSkills: ['Blind Hiring', 'Frontend', 'Fairness'],
  },
  {
    id: 'tb-2',
    title: 'Prompt, Verify, Fix: Acing AI-Assisted Coding Tasks',
    category: 'AI Workflow',
    author: 'Meera Krishnan',
    published: 'Dec 18, 2026',
    readTime: '5 min read',
    excerpt:
      'In Task 3, blindly copying AI output loses marks. Here is how top candidates ask sharp questions and catch subtle bugs fast.',
    body: [
      'Real frontend teams use AI every day—so modern assessments should test how responsibly you collaborate with an AI helper.',
      'Always check edge cases the AI skips: uppercase/lowercase mismatches, extra spaces, missing React keys, and mobile overflow.',
    ],
    keyTakeaways: [
      'Clear questions to AI: 8 marks.',
      'Checking and correcting AI mistakes: 12 marks.',
      'Working final output: 10 marks.',
    ],
    relatedSkills: ['AI Helper', 'JavaScript', 'Debugging'],
  },
  {
    id: 'tb-3',
    title: 'Designing Web Apps for Low-End Phones & 3G Networks',
    category: 'Accessibility',
    author: 'Arjun Joshi',
    published: 'Dec 14, 2026',
    readTime: '4 min read',
    excerpt:
      'Why PDFs and crisp text notes beat heavy videos—and why automatic exam saving protects students during disconnections.',
    body: [
      'Students outside metro hubs often prepare and test on budget smartphones with intermittent data. Putting lightweight PDF notes before embedded videos keeps learning accessible to everyone.',
      'Auto-saving answers and never counting a disconnection against the 3-attempt limit keeps the hiring process genuinely fair.',
    ],
    keyTakeaways: [
      'Load PDFs and text first.',
      'Auto-save exam progress continuously.',
      'Support English & Hindi instructions throughout.',
    ],
    relatedSkills: ['Performance', 'Hindi UI', 'Mobile-First'],
  },
];
