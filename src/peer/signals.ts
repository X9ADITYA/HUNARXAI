// Decides what to do with the messages that set up the call.
// A hello carries its sender's id, an offer names the hello it answers, an answer names its offer,
// so anything left over from before a reload or from another round is ignored.
import type { Signal } from './logic';

export type Decision =
  | { act: 'offer'; to: string }
  | { act: 'answer'; id: string; sdp: string }
  | { act: 'accept'; sdp: string }
  | { act: 'left' }
  | null;

const read = (signal: Signal): Record<string, string> => {
  try {
    return JSON.parse(signal.data) ?? {};
  } catch {
    return {};
  }
};

export function decide(signals: Signal[], own: { offerer: boolean; helloId: string; offerId: string }): Decision {
  const lastBye = signals.map((s) => s.kind).lastIndexOf('bye');
  const newestFirst = signals.slice(lastBye + 1).reverse().map((s): Record<string, string> => ({ ...read(s), kind: s.kind }));
  if (own.offerer) {
    const hello = newestFirst.find((s) => s.kind === 'hello' && s.id);
    if (hello) return { act: 'offer', to: hello.id };
    const answer = newestFirst.find((s) => s.kind === 'answer' && s.id === own.offerId && s.sdp);
    if (answer) return { act: 'accept', sdp: answer.sdp };
  } else {
    const offer = newestFirst.find((s) => s.kind === 'offer' && s.to === own.helloId && s.sdp);
    if (offer) return { act: 'answer', id: offer.id, sdp: offer.sdp };
  }
  return lastBye >= 0 ? { act: 'left' } : null;
}

/** The side that waits for offers says hello again when a call does not come up, less often each time. */
export function shouldGreetAgain(o: { offerer: boolean; state: string; sinceMs: number; tries: number; partnerOnline: boolean }): boolean {
  if (o.offerer || !o.partnerOnline || o.state === 'connected') return false;
  return o.sinceMs >= Math.min(60_000, (o.state === 'failed' ? 5000 : 15_000) * 2 ** o.tries);
}
