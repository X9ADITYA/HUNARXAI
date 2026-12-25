// Rules of the tests page and of a job's list of tests. No browser needed.
export const DISCUSSION = 'discussion';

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

export const testLink = (step: string, jobId?: string) => {
  const job = jobId ? `job=${encodeURIComponent(jobId)}` : '';
  if (step === DISCUSSION) return `/student/peer${job && `?${job}`}`;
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
