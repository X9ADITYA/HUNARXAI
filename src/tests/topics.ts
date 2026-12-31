// The levels of the Tests page: subject, then topic, then the types of test there are for it.
import { TEACHING } from './logic';

export type Text = { en: string; hi: string };
type Test = { id: string; level: number; title: Text };
export type Topic<T> = { id: string; title: Text; tests: T[]; teach?: string };

type Plan = { id: string; title: Text; tests: string[]; teach?: string };
const same = (text: string): Text => ({ en: text, hi: text });

/** The languages with lessons in Teach the AI. */
const LESSONS = [{ language: 'python', title: same('Python') }, { language: 'javascript', title: same('JavaScript') }];

/** `teach` is the language of the Teach the AI lessons shown with the topic. */
const PLAN: Record<string, Plan[]> = {
  python: [{ id: 'functions', title: { en: 'Functions', hi: 'फ़ंक्शन' }, tests: ['python-1', 'python-2'], teach: 'python' }],
  sql: [{ id: 'queries', title: { en: 'Queries', hi: 'क्वेरी' }, tests: ['sql-1', 'sql-2'] }],
  javascript: [
    { id: 'loops', title: { en: 'Loops and conditions', hi: 'लूप और कंडीशन' }, tests: ['javascript-1'], teach: 'javascript' },
    { id: 'server', title: { en: 'Data from a server', hi: 'सर्वर से डेटा' }, tests: ['javascript-2'] },
  ],
  datastructures: [
    { id: 'linked-lists', title: { en: 'Linked lists', hi: 'लिंक्ड लिस्ट' }, tests: ['oral-1'] },
    { id: 'stack-queue-tree', title: same('Stack, queue and tree'), tests: ['oral-2'] },
  ],
};

/** The topics of one subject. A test that is not in the plan gets a topic of its own, so none is ever hidden. */
export function topicsOf<T extends Test>(subject: { id: string; tests: T[] }): Topic<T>[] {
  if (subject.id === TEACHING.id) return LESSONS.map(({ language, title }) => ({ id: language, title, tests: [], teach: language }));
  const planned = (PLAN[subject.id] ?? [])
    .map(({ tests, ...topic }) => ({ ...topic, tests: subject.tests.filter((test) => tests.includes(test.id)) }))
    .filter((topic) => topic.tests.length);
  const taken = new Set(planned.flatMap((topic) => topic.tests.map((test) => test.id)));
  return [...planned, ...subject.tests.filter((test) => !taken.has(test.id))
    .map((test) => ({ id: test.id, title: test.title, tests: [test] }))];
}
