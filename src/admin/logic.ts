// Rules of the admin panel that need no browser.
export type StudentRow = {
  candidateCode: string; attempts: number; liveTests: number; lessons: number; peerSessions: number;
  passed: number; needsReview: number; lastActiveAt: string | null; analysed: boolean; score: number | null;
};
type View = { search: string; filter: string; sort: string };
type LiveTest = { reviewStatus: string | null; finishedAt: string | null };

export const hasTests = (s: StudentRow) => s.liveTests + s.peerSessions > 0;

export const FILTERS: Record<string, { name: string; keep: (s: StudentRow) => boolean }> = {
  all: { name: 'All', keep: () => true },
  review: { name: 'Needs review', keep: (s) => s.needsReview > 0 },
  recorded: { name: 'Took a live test or taught', keep: (s) => hasTests(s) || s.lessons > 0 },
  unscored: { name: 'Not analysed', keep: (s) => hasTests(s) && !s.analysed },
};

export const SORTS: Record<string, string> = { new: 'Newest activity first', old: 'Oldest activity first', score: 'Highest score first' };

/** Students without any activity, or without a score, always come last. */
export function visibleStudents(students: StudentRow[], { search, filter, sort }: View): StudentRow[] {
  const wanted = search.trim().toUpperCase();
  const at = (s: StudentRow) => (sort === 'score' ? s.score : s.lastActiveAt ? Date.parse(s.lastActiveAt) : null);
  return students
    .filter((s) => s.candidateCode.toUpperCase().includes(wanted) && FILTERS[filter].keep(s))
    .sort((a, b) => {
      const [x, y] = [at(a), at(b)];
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      return sort === 'old' ? x - y : y - x;
    });
}

const LOST_MS = 10 * 60_000; // the server lets a check be repeated when it has run this long

export function mayRecheck({ reviewStatus, finishedAt }: LiveTest, now: number): boolean {
  if (reviewStatus === 'processing') return finishedAt !== null && now - Date.parse(finishedAt) > LOST_MS;
  return reviewStatus === 'clear' || reviewStatus === 'needs_review';
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const dateText = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
