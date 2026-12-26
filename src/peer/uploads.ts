// Sends recorded pieces one at a time and keeps trying until the server would no longer take them.
export type Piece = { phase: number; seq: number; blob: Blob; until: number };

const isFinal = (status?: number) => status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429;

export function createUploads(o: {
  put: (piece: Piece, signal: AbortSignal) => Promise<unknown>;
  now: () => number;
  wait: (ms: number) => Promise<unknown>;
  onChange: (state: { pending: number; lost: number }) => void;
  /** Waited for before every try, so something more important can go first. */
  turn?: () => Promise<unknown>;
}) {
  const queue: Piece[] = [];
  let lost = 0;
  let work: Promise<void> | null = null;
  let sending: AbortController | null = null;
  const report = () => o.onChange({ pending: queue.length, lost });

  async function send(piece: Piece) {
    for (let tries = 1; ; tries++) {
      await o.turn?.();
      const attempt = new AbortController();
      sending = attempt;
      try {
        await o.put(piece, attempt.signal);
        return;
      } catch (error) {
        if (attempt.signal.aborted) continue;
        if (isFinal((error as { status?: number }).status) || o.now() > piece.until) {
          console.error('A recorded piece was not saved:', (error as Error).message);
          lost++;
          return;
        }
        await o.wait(Math.min(8000, 1000 * tries));
      } finally {
        sending = null;
      }
    }
  }

  async function drain() {
    while (queue.length) {
      await send(queue[0]);
      queue.shift();
      report();
    }
    work = null;
  }

  return {
    add(piece: Piece) {
      queue.push(piece);
      report();
      work ??= drain();
    },
    /** Stops the piece on its way; it is sent again on its next turn. */
    interrupt: () => sending?.abort(),
    idle: async () => { while (work) await work; },
  };
}
