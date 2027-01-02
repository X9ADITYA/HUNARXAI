import { describe, expect, it } from 'vitest';
import { mayRecheck, visibleStudents, type StudentRow } from './logic';

const student = (candidateCode: string, more: Partial<StudentRow> = {}): StudentRow =>
  ({ candidateCode, attempts: 0, liveTests: 0, lessons: 0, peerSessions: 0, passed: 0, needsReview: 0, lastActiveAt: null, analysed: false, score: null, ...more });
const all = [
  student('C-IDLE'),
  student('C-OLD', { liveTests: 1, analysed: true, score: 40, lastActiveAt: '2026-12-01T10:00:00Z' }),
  student('C-NEW', { attempts: 1, needsReview: 1, lastActiveAt: '2026-12-20T10:00:00Z' }),
];
const codes = (search: string, filter: string, sort = 'new') =>
  visibleStudents(all, { search, filter, sort }).map((s) => s.candidateCode);

describe('the student list', () => {
  it('sorts by last activity, with idle students last both ways', () => {
    expect(codes('', 'all')).toEqual(['C-NEW', 'C-OLD', 'C-IDLE']);
    expect(codes('', 'all', 'old')).toEqual(['C-OLD', 'C-NEW', 'C-IDLE']);
  });
  it('sorts by score, with unscored students last', () => {
    expect(codes('', 'all', 'score')[0]).toBe('C-OLD');
  });
  it('searches by code and filters', () => {
    expect(codes(' old ', 'all')).toEqual(['C-OLD']);
    expect(codes('', 'review')).toEqual(['C-NEW']);
    expect(codes('', 'recorded')).toEqual(['C-OLD']);
    expect(codes('', 'unscored')).toEqual([]);
  });
});

describe('running the check again', () => {
  const finishedAt = '2026-12-20T10:00:00Z';
  const now = Date.parse(finishedAt);
  it('is never offered after a person decided or before the end', () => {
    for (const reviewStatus of ['cleared', 'confirmed', null]) expect(mayRecheck({ reviewStatus, finishedAt }, now)).toBe(false);
  });
  it('waits ten minutes for a running check', () => {
    expect(mayRecheck({ reviewStatus: 'clear', finishedAt }, now)).toBe(true);
    expect(mayRecheck({ reviewStatus: 'processing', finishedAt }, now + 9 * 60_000)).toBe(false);
    expect(mayRecheck({ reviewStatus: 'processing', finishedAt }, now + 11 * 60_000)).toBe(true);
  });
});
