// Rules of the peer teaching test that need no browser: time, instructions, recording pieces.
import type { Lang, Text } from '../test-lab/steps';

export type PhaseKind = 'prepare' | 'teach' | 'doubts' | 'explain' | 'answer';
export type Phase = {
  index: number; kind: PhaseKind; round: number; rounds: number;
  startsAt: string; endsAt: string; youTeach: boolean | null;
  ready: number[]; // who wants to go on early, in a friends' room
};
export type Session = {
  id: string; track: string; subjects: Text[]; startsAt: string; pace: 'full' | 'quick';
  minutes: number; places: number; booked: number; joined: boolean; status: 'upcoming' | 'open' | 'live' | 'over';
  roomCode: string | null; // only a room that friends start themselves
};
export type Signal = { id: number; kind: 'hello' | 'offer' | 'answer' | 'bye'; data: string };
export type Room = {
  status: 'waiting' | 'live' | 'finished' | 'not_matched';
  serverNow: string; startsAt: string; checkedIn: number; segmentSeconds: number; phaseCount: number;
  roomCode: string | null;
  phase: Phase | null;
  me: { slot: number; candidateCode: string } | null;
  partner: { slot: number; candidateCode: string; online: boolean } | null;
  offerer: boolean;
  card: { subject: Text; title: Text; task: Text; code: string } | null;
  question: Text | null;
  signals: Signal[];
  iceServers: RTCIceServer[];
};

const POLL_MS = 1500;
const OUTAGE_MS = 15_000; // how long to trust an ended phase while the server is silent
export const LATE_MS = 90_000; // the server takes audio this long after a phase
export const VIDEO_LATE_MS = 600_000; // and video this long

/** Server time minus this computer's time, assuming the reply took as long as the request. */
export const clockOffset = (serverNow: string, sentAt: number, receivedAt: number) =>
  Date.parse(serverNow) - (sentAt + receivedAt) / 2;

export const msLeft = (iso: string, now: number) => Math.max(0, Date.parse(iso) - now);

export function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ''}${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}

export function whenText(iso: string, lang: Lang, timeZone?: string): string {
  return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZoneName: 'short', timeZone,
  }).format(new Date(iso));
}

/** Asks again just after a phase ends, so the next one starts on time. */
export function pollDelay(endsAt: string | null, now: number): number {
  const left = endsAt ? Date.parse(endsAt) - now : -1;
  return left > 0 ? Math.min(POLL_MS, left + 100) : POLL_MS;
}

export type InstructionKey = 'prepare' | 'teachYou' | 'teachPartner' | 'doubtsYou' | 'doubtsPartner' | 'explain' | 'answer';
export function instructionKey({ kind, youTeach }: Pick<Phase, 'kind' | 'youTeach'>): InstructionKey {
  if (kind === 'teach') return youTeach ? 'teachYou' : 'teachPartner';
  if (kind === 'doubts') return youTeach ? 'doubtsYou' : 'doubtsPartner';
  return kind;
}

/** Whether this student is asked to end the step early, by the same rule as the server. */
export const mayGoOn = ({ kind, youTeach }: Pick<Phase, 'kind' | 'youTeach'>) =>
  kind === 'teach' ? youTeach === true : kind === 'doubts' ? youTeach === false : true;

/** What the moderator adds during a step: nothing is heard, or time is almost over. */
export function nudgeOf(phase: Pick<Phase, 'kind' | 'youTeach'>, leftMs: number, quietMs: number): 'quiet' | 'time' | null {
  if (phase.kind === 'prepare') return null;
  if (leftMs < 15_000) return 'time';
  return quietMs > 10_000 && (phase.kind !== 'teach' || phase.youTeach) && phase.kind !== 'doubts' ? 'quiet' : null;
}

/** The call has no sound while each student talks to the AI. */
export const isSilent = (phase: Phase | null) => phase?.kind === 'explain' || phase?.kind === 'answer';

export const shouldRecord = (phase: Phase | null, now: number) =>
  Boolean(phase) && phase!.kind !== 'prepare' && now < Date.parse(phase!.endsAt) + OUTAGE_MS;

/** Length of the next audio piece. A leftover under 1.5 s is kept in the same piece. */
export function pieceMs(endsAt: string, now: number, segmentSeconds: number): number {
  const left = Date.parse(endsAt) - now;
  const full = segmentSeconds * 1000;
  return left > 0 && left < full + 1500 ? left + 2000 : full;
}

/** Tenths of a second into the phase: always rising, also after a page reload. */
export function nextSeq(startsAt: string, now: number, last = -1): number {
  const tenths = Math.floor((now - Date.parse(startsAt)) / 100);
  return Math.min(9999, Math.max(0, last + 1, tenths));
}

/** What the recording holds right now. Muting silences the video too. */
export function recordingOf({ voice, video, muted }: { voice: boolean; video: boolean; muted: boolean }): 'both' | 'voice' | 'video' | null {
  if (video) return muted ? 'video' : 'both';
  return voice && !muted ? 'voice' : null;
}

/** What to tell the student about the call, or null when it works. */
export function callNote(state: string, sinceMs: number, partnerOnline: boolean): 'partnerAway' | 'cannotConnect' | 'connecting' | null {
  if (state === 'connected') return null;
  if (state === 'left' || !partnerOnline) return 'partnerAway';
  return state === 'failed' || sinceMs > 15_000 ? 'cannotConnect' : 'connecting';
}
