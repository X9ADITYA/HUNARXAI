import { expect, it, vi } from 'vitest';
import { createUploads, type Piece } from './uploads';

const piece = (seq: number, until = 100): Piece => ({ phase: 1, seq, blob: new Blob(['x']), until });

function setup(put: (piece: Piece) => Promise<unknown>) {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  let time = 0;
  const seen: { pending: number; lost: number }[] = [];
  const uploads = createUploads({ put, now: () => time, wait: async () => { time += 30; }, onChange: (state) => seen.push(state) });
  return { uploads, seen };
}

it('sends one at a time, in order, and tries again', async () => {
  const sent: number[] = [];
  let active = 0;
  let most = 0;
  let failures = 2;
  const { uploads, seen } = setup(async ({ seq }) => {
    most = Math.max(most, ++active);
    await Promise.resolve();
    active--;
    if (failures-- > 0) throw new Error('offline');
    sent.push(seq);
  });
  uploads.add(piece(1));
  uploads.add(piece(2));
  await uploads.idle();
  expect(sent).toEqual([1, 2]);
  expect(most).toBe(1);
  expect(seen.at(-1)).toEqual({ pending: 0, lost: 0 });
});

it('gives up when the server refuses or it is too late, and says so', async () => {
  const refused = vi.fn().mockRejectedValue(Object.assign(new Error('no'), { status: 409 }));
  const first = setup(refused);
  first.uploads.add(piece(1));
  await first.uploads.idle();
  expect(refused).toHaveBeenCalledTimes(1);
  expect(first.seen.at(-1)).toEqual({ pending: 0, lost: 1 });

  const offline = vi.fn().mockRejectedValue(new Error('offline'));
  const second = setup(offline);
  second.uploads.add(piece(1));
  await second.uploads.idle();
  expect(offline).toHaveBeenCalledTimes(5);
  expect(second.seen.at(-1)).toEqual({ pending: 0, lost: 1 });
});

it('lets the voice go before the video, also when a video is already on its way', async () => {
  const sent: string[] = [];
  const wait = async () => {};
  const voice = createUploads({ put: async ({ seq }) => { sent.push(`voice ${seq}`); }, now: () => 0, wait, onChange: () => {} });
  let tries = 0;
  const video = createUploads({
    put: ({ seq }, signal) => new Promise<void>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
      if (++tries > 1) { sent.push(`video ${seq}`); resolve(); }
    }),
    now: () => 0, wait, onChange: () => {}, turn: () => voice.idle(),
  });
  video.add(piece(1));
  await vi.waitFor(() => expect(tries).toBe(1));
  voice.add(piece(2));
  video.interrupt();
  await video.idle();
  expect(sent).toEqual(['voice 2', 'video 1']);
});
