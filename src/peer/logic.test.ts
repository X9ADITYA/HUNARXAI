import { describe, expect, it } from 'vitest';
import { callNote, clock, clockOffset, instructionKey, isSilent, mayGoOn, nextSeq, nudgeOf, pieceMs, pollDelay, recordingOf, shouldRecord, type Phase } from './logic';

const T0 = Date.parse('2026-12-27T05:31:00Z');
const at = (seconds: number) => new Date(T0 + seconds * 1000).toISOString();
const phase = (kind: Phase['kind'], youTeach: boolean | null = null): Phase =>
  ({ index: 1, kind, round: 1, rounds: 2, startsAt: at(0), endsAt: at(40), youTeach, ready: [] });

describe('time', () => {
  it('follows the server clock, not this computer’s', () => {
    const offset = clockOffset(at(0), T0 - 60_100, T0 - 59_900);
    expect(offset).toBe(60_000);
  });
  it('is shown in minutes and seconds', () => {
    expect([clock(0), clock(9_001), clock(150_000), clock(3_600_000)]).toEqual(['00:00', '00:10', '02:30', '1:00:00']);
  });
  it('asks for the next phase as soon as this one ends', () => {
    expect(pollDelay(at(40), T0)).toBe(1500);
    expect(pollDelay(at(1), T0)).toBe(1100);
    expect(pollDelay(at(-1), T0)).toBe(1500);
    expect(pollDelay(null, T0)).toBe(1500);
  });
});

describe('phases', () => {
  it('tell each student what to do', () => {
    expect(instructionKey(phase('teach', true))).toBe('teachYou');
    expect(instructionKey(phase('teach', false))).toBe('teachPartner');
    expect(instructionKey(phase('doubts', false))).toBe('doubtsPartner');
    expect(instructionKey(phase('explain'))).toBe('explain');
  });
  it('turn the call sound off only while talking to the AI', () => {
    expect((['prepare', 'teach', 'doubts', 'explain', 'answer'] as const).filter((kind) => isSilent(phase(kind)))).toEqual(['explain', 'answer']);
  });
  it('are recorded, except the preparation and a phase that ended long ago', () => {
    expect(shouldRecord(null, T0)).toBe(false);
    expect(shouldRecord(phase('prepare'), T0)).toBe(false);
    expect(shouldRecord(phase('teach', false), T0)).toBe(true);
    expect(shouldRecord(phase('teach'), T0 + 41_000)).toBe(true);
    expect(shouldRecord(phase('teach'), T0 + 56_000)).toBe(false);
  });
});

describe('audio pieces', () => {
  it('have the asked length, without a tiny last one', () => {
    expect(pieceMs(at(40), T0, 8)).toBe(8000);
    expect(pieceMs(at(40), T0 + 31_900, 8)).toBe(10_100);
    expect(pieceMs(at(40), T0 + 41_000, 8)).toBe(8000);
  });
  it('are numbered upwards, also after a reload', () => {
    const before = nextSeq(at(0), T0 + 8000, 0);
    expect(before).toBe(80);
    expect(nextSeq(at(0), T0 + 11_000)).toBeGreaterThan(before);
    expect(nextSeq(at(0), T0 + 8000, before)).toBe(81);
    expect(nextSeq(at(0), T0 - 500)).toBe(0);
    expect(nextSeq(at(0), T0 + 5_000_000)).toBe(9999);
  });
});

it('says plainly when the call does not work', () => {
  expect(callNote('connected', 0, false)).toBeNull();
  expect(callNote('connecting', 2000, true)).toBe('connecting');
  expect(callNote('waiting', 16_000, true)).toBe('cannotConnect');
  expect(callNote('failed', 0, true)).toBe('cannotConnect');
  expect(callNote('left', 0, true)).toBe('partnerAway');
  expect(callNote('waiting', 0, false)).toBe('partnerAway');
});

it('says what is being recorded', () => {
  expect(recordingOf({ voice: true, video: true, muted: false })).toBe('both');
  expect(recordingOf({ voice: true, video: false, muted: false })).toBe('voice');
  expect(recordingOf({ voice: true, video: true, muted: true })).toBe('video');
  expect(recordingOf({ voice: true, video: false, muted: true })).toBeNull();
  expect(recordingOf({ voice: false, video: false, muted: false })).toBeNull();
});

describe('the moderator', () => {
  it('asks only the one whose turn it is to go on', () => {
    expect(mayGoOn({ kind: 'teach', youTeach: true })).toBe(true);
    expect(mayGoOn({ kind: 'teach', youTeach: false })).toBe(false);
    expect(mayGoOn({ kind: 'doubts', youTeach: false })).toBe(true);
    expect(mayGoOn({ kind: 'answer', youTeach: null })).toBe(true);
  });

  it('speaks up when it hears nothing or time is almost over', () => {
    const teaching = { kind: 'teach' as const, youTeach: true };
    expect(nudgeOf(teaching, 60_000, 11_000)).toBe('quiet');
    expect(nudgeOf({ kind: 'teach', youTeach: false }, 60_000, 11_000)).toBe(null);
    expect(nudgeOf(teaching, 14_000, 0)).toBe('time');
    expect(nudgeOf({ kind: 'prepare', youTeach: null }, 5000, 60_000)).toBe(null);
  });
});
