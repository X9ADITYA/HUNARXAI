import { describe, expect, it } from 'vitest';
import { jobFirst, lessonStanding, liveStanding, nextOnHome, nextStep, percentOf, skillGroups, talkStanding, testLink } from './logic';

describe('tests page', () => {
  it('shows the best try of a test', () => {
    const tries = [
      { testId: 'sql-1', state: 'not_passed', score: 50 }, { testId: 'sql-1', state: 'passed', score: 75 },
      { testId: 'sql-1', state: 'unfinished', score: null }, { testId: 'python-1', state: 'passed', score: 100 },
    ];
    expect(liveStanding(tries, 'sql-1')).toEqual({ state: 'passed', score: 75 });
    expect(liveStanding(tries, 'sql-2')).toEqual({ state: 'new', score: null });
  });
  it('shows the best lesson given to the AI on a topic', () => {
    const lesson = (topicId: string, status: string, score: number | null = null) => ({ topicId, status, score });
    expect(lessonStanding([lesson('a', 'open'), lesson('a', 'ready', 40), lesson('a', 'ready', 75), lesson('b', 'failed')], 'a')).toEqual({ state: 'done', score: 75 });
    expect(lessonStanding([lesson('b', 'failed')], 'b')).toEqual({ state: 'no_report', score: null });
    expect(lessonStanding([], 'a')).toEqual({ state: 'new', score: null });
  });
  it('keeps a zero score apart from no score', () => {
    expect(talkStanding([{ status: 'ready', score: 0 }])).toEqual({ state: 'done', score: 0 });
    expect(talkStanding([{ status: 'processing', score: null }]).state).toBe('report');
    expect(talkStanding([{ status: 'ready', score: null }]).state).toBe('not_judged');
    expect(percentOf([{ passed: true }, { passed: true }, { passed: false }])).toBe(67);
  });
});

describe('a job as a list of tests', () => {
  it('links each step back to the job', () => {
    expect(testLink('sql-1', 'job_1')).toBe('/student/live-test?test=sql-1&job=job_1');
    expect(testLink('discussion', 'job_1')).toBe('/student/teach?job=job_1');
    expect(testLink('discussion')).toBe('/student/teach');
  });
  it('knows what comes next', () => {
    expect(nextStep({ id: 'j', toTake: ['sql-1'] })).toBe('take');
    expect(nextStep({ id: 'j', toTake: [] })).toBe('checking');
    expect(nextStep({ id: 'j', toTake: [], canApply: true })).toBe('apply');
    expect(nextStep({ id: 'j', toTake: ['sql-1'], applied: true })).toBe('applied');
    expect(jobFirst([{ id: 'a' }, { id: 'b' }], 'b').map((j) => j.id)).toEqual(['b', 'a']);
  });
});

describe('skills and the next step', () => {
  const test = (id: string, skill: string, level: number) => ({ id, skill, level, title: { en: id, hi: id } });
  it('puts tests under their skill, in a fixed order', () => {
    const groups = skillGroups([test('go-1', 'go', 1), test('sql-2', 'sql', 2), test('sql-1', 'sql', 1), test('python-1', 'python', 1)]);
    expect(groups.map((g) => g.id)).toEqual(['python', 'sql', 'go', 'teaching']);
    expect(groups[1].tests.map((t) => t.id)).toEqual(['sql-1', 'sql-2']);
  });
  it('finds the most useful next step', () => {
    const job = (id: string, more = {}) => ({ id, open: true, toTake: ['sql-1'], ...more });
    const ready = job('b', { toTake: [], canApply: true });
    expect(nextOnHome([job('a'), ready], [{ status: 'pending' }], {})).toEqual({ kind: 'call' });
    expect(nextOnHome([job('a'), ready], [], {})).toEqual({ kind: 'apply', job: ready });
    expect(nextOnHome([], [], {})).toEqual({ kind: 'first' });
  });
});
