// Rules of the tests page and of a job's list of tests. No browser needed.
/** The id of the Teach the AI badge. Group discussions gave it before. */
export const TEACH_BADGE = 'discussion';

type Try = { testId: string; state: string; score: number | null };
type Talk = { status: string; score: number | null };
type Job = { id: string; toTake?: string[]; canApply?: boolean; applied?: boolean };
export type Standing = { state: string; score: number | null };

export const percentOf = (results: { passed: boolean }[]) =>
  (results.length ? Math.round((100 * results.filter((r) => r.passed).length) / results.length) : 0);

const highest = (scores: (number | null)[]) => {
  const found = scores.filter((s): s is number => s !== null);
  return found.length ? Math.max(...found) : null;
};

/** The best state and score over all tries of one live code test. */
export function liveStanding(tries: Try[], testId: string): Standing {
  const mine = tries.filter((t) => t.testId === testId);
  const state = ['passed', 'checking', 'not_passed', 'not_counted', 'unfinished'].find((s) => mine.some((t) => t.state === s));
  return { state: state ?? 'new', score: highest(mine.map((t) => t.score)) };
}

export function talkStanding(talks: Talk[]): Standing {
  const score = highest(talks.map((t) => t.score));
  if (score !== null) return { state: 'done', score };
  return { state: talks.some((t) => t.status !== 'ready' && t.status !== 'none') ? 'report' : talks.length ? 'not_judged' : 'new', score };
}

type Lesson = { topicId: string; status: string; score: number | null };
const LESSON_STATE: Record<string, string> = { open: 'unfinished', processing: 'report', ready: 'done', failed: 'no_report' };
export const lessonState = (status: string) => LESSON_STATE[status] ?? status;

/** The best state and score over all lessons a student gave the AI on one topic. */
export function lessonStanding(lessons: Lesson[], topicId: string): Standing {
  const mine = lessons.filter((lesson) => lesson.topicId === topicId);
  const status = ['ready', 'processing', 'failed', 'open'].find((s) => mine.some((lesson) => lesson.status === s));
  return { state: status ? lessonState(status) : 'new', score: highest(mine.map((lesson) => lesson.score)) };
}

export const testLink = (step: string, jobId?: string) => {
  const job = jobId ? `job=${encodeURIComponent(jobId)}` : '';
  if (step === TEACH_BADGE) return `/student/teach${job && `?${job}`}`;
  return `/student/live-test?test=${encodeURIComponent(step)}${job && `&${job}`}`;
};

export const jobLink = (jobId: string) => `/student/jobs?job=${encodeURIComponent(jobId)}`;

/** What a student can do next for a job. */
export function nextStep(job: Job): 'applied' | 'apply' | 'take' | 'checking' {
  if (job.applied) return 'applied';
  if (job.canApply) return 'apply';
  return job.toTake?.length ? 'take' : 'checking';
}

export const jobFirst = <T extends { id: string }>(jobs: T[], id: string | null): T[] =>
  [...jobs].sort((a, b) => Number(b.id === id) - Number(a.id === id));

type Text = { en: string; hi: string };
type Test = { id: string; skill: string; level: number; title: Text; skillTitle?: Text };

const same = (text: string): Text => ({ en: text, hi: text });
/** The skills in the order they are shown. One that is missing here still gets its own section. */
const SKILLS: Record<string, { title: Text; about: Text }> = {
  python: { title: same('Python'), about: { en: 'Read and change functions.', hi: 'फ़ंक्शन पढ़िए और बदलिए।' } },
  sql: { title: same('SQL'), about: { en: 'Filter, sort and group data.', hi: 'डेटा फ़िल्टर, सॉर्ट और ग्रुप कीजिए।' } },
  javascript: { title: same('JavaScript'), about: { en: 'Read code that runs in web pages.', hi: 'वेब पेज में चलने वाला कोड पढ़िए।' } },
  datastructures: { title: { en: 'Data structures', hi: 'डेटा स्ट्रक्चर' }, about: { en: 'Oral tests: look, listen and answer aloud.', hi: 'ओरल टेस्ट: देखिए, सुनिए और बोलकर जवाब दीजिए।' } },
};
export const TEACHING = {
  id: 'teaching', title: { en: 'Communication and teaching', hi: 'बातचीत और पढ़ाना' },
  about: { en: 'Explain code to the AI. It asks doubts like a student.', hi: 'AI को कोड समझाइए। वह स्टूडेंट की तरह डाउट पूछेगा।' },
};

/** The tests under their skills. Without a catalog (nobody is signed in) only the skills. */
export function skillGroups<T extends Test>(catalog: T[]): { id: string; title: Text; about: Text; tests: T[] }[] {
  const known = Object.keys(SKILLS);
  const found = catalog.length ? [...new Set(catalog.map((test) => test.skill))] : known;
  const place = (id: string) => (known.includes(id) ? known.indexOf(id) : known.length);
  const groups = found.sort((a, b) => place(a) - place(b)).map((id) => ({
    id,
    title: catalog.find((test) => test.skill === id)?.skillTitle ?? SKILLS[id]?.title ?? same(id),
    about: SKILLS[id]?.about ?? same(''),
    tests: catalog.filter((test) => test.skill === id).sort((a, b) => a.level - b.level),
  }));
  return [...groups, { ...TEACHING, tests: [] }];
}

type Invite = { id: string; status: string; jobTitle: string; company: string };

/** What the employer answered to an application. Calls come newest first and name the job only by its title. */
export function applicationState(job: { title: string; company: string }, invites: Invite[]) {
  const invite = invites.find((i) => i.jobTitle === job.title && i.company === job.company);
  return { state: invite?.status ?? 'applied', invite };
}

type HomeJob = Job & { open: boolean };

/** The one thing worth doing next. */
export function nextOnHome<T extends HomeJob>(jobs: T[], invites: { status: string }[], states: Record<string, string>): { kind: string; job?: T } {
  if (invites.some((invite) => invite.status === 'pending')) return { kind: 'call' };
  const open = jobs.filter((job) => job.open);
  const ready = open.find((job) => nextStep(job) === 'apply');
  if (ready) return { kind: 'apply', job: ready };
  // The job that needs the fewest tests more.
  const [nearest] = open.filter((job) => nextStep(job) === 'take').sort((a, b) => a.toTake!.length - b.toTake!.length);
  if (nearest) return { kind: 'take', job: nearest };
  if (Object.values(states).includes('checking')) return { kind: 'wait' };
  return { kind: jobs.some((job) => job.applied) ? 'done' : 'first' };
}
