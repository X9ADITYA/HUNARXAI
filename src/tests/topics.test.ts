import { describe, expect, it } from 'vitest';
import { topicsOf } from './topics';

const test = (id: string) => ({ id, level: 1, title: { en: id, hi: id } });

describe('topicsOf', () => {
  it('puts the tests of one topic together with its Teach the AI lessons', () => {
    expect(topicsOf({ id: 'python', tests: [test('python-1'), test('python-2')] }))
      .toMatchObject([{ id: 'functions', teach: 'python', tests: [{ id: 'python-1' }, { id: 'python-2' }] }]);
  });
  it('gives a test that is not in the plan a topic of its own', () => {
    expect(topicsOf({ id: 'python', tests: [test('python-9')] })).toMatchObject([{ id: 'python-9', tests: [{ id: 'python-9' }] }]);
  });
  it('shows one topic for each language under teaching', () => {
    expect(topicsOf({ id: 'teaching', tests: [] }).map((t) => t.teach)).toEqual(['python', 'javascript']);
  });
});
