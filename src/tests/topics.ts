// The levels of the Tests page: subject, then topic, then the types of test there are for it.
import { TEACHING } from './logic';

export type Text = { en: string; hi: string };
type Test = { id: string; level: number; title: Text };
export type Topic<T> = { id: string; title: Text; tests: T[]; talk?: string };

type Plan = { id: string; title: Text; tests: string[]; talk?: string };
const same = (text: string): Text => ({ en: text, hi: text });

/** The group discussions there are, one for each track. */
const TALKS = [
  { track: 'python', title: { en: 'Python basics', hi: 'पाइथन बेसिक्स' } },
  { track: 'web', title: { en: 'Frontend and backend', hi: 'फ्रंटएंड और बैकएंड' } },
  { track: 'data', title: { en: 'Python and SQL', hi: 'पाइथन और SQL' } },
];

/** `talk` is the group discussion that covers the topic. Only discussions that exist are named here. */
const PLAN: Record<string, Plan[]> = {
  python: [{ id: 'functions', title: { en: 'Functions', hi: 'फ़ंक्शन' }, tests: ['python-1', 'python-2'], talk: 'python' }],
  sql: [{ id: 'queries', title: { en: 'Queries', hi: 'क्वेरी' }, tests: ['sql-1', 'sql-2'], talk: 'data' }],
  javascript: [
    { id: 'loops', title: { en: 'Loops and conditions', hi: 'लूप और कंडीशन' }, tests: ['javascript-1'], talk: 'web' },
    { id: 'server', title: { en: 'Data from a server', hi: 'सर्वर से डेटा' }, tests: ['javascript-2'], talk: 'web' },
  ],
  datastructures: [
    { id: 'linked-lists', title: { en: 'Linked lists', hi: 'लिंक्ड लिस्ट' }, tests: ['oral-1'] },
    { id: 'stack-queue-tree', title: same('Stack, queue and tree'), tests: ['oral-2'] },
  ],
};

/** The topics of one subject. A test that is not in the plan gets a topic of its own, so none is ever hidden. */
export function topicsOf<T extends Test>(subject: { id: string; tests: T[] }): Topic<T>[] {
  if (subject.id === TEACHING.id) return TALKS.map(({ track, title }) => ({ id: track, title, tests: [], talk: track }));
  const planned = (PLAN[subject.id] ?? [])
    .map(({ tests, ...topic }) => ({ ...topic, tests: subject.tests.filter((test) => tests.includes(test.id)) }))
    .filter((topic) => topic.tests.length);
  const taken = new Set(planned.flatMap((topic) => topic.tests.map((test) => test.id)));
  return [...planned, ...subject.tests.filter((test) => !taken.has(test.id))
    .map((test) => ({ id: test.id, title: test.title, tests: [test] }))];
}
