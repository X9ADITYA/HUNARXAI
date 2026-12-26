// Browsers slow down page timers in background tabs; a worker's timers keep their pace.
let worker: Worker | null | undefined;
const waiting = new Map<number, () => void>();
let next = 0;

function timerWorker() {
  if (worker === undefined) {
    try {
      const url = URL.createObjectURL(new Blob(['onmessage = (e) => setTimeout(() => postMessage(e.data[0]), e.data[1])'], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = ({ data }) => { waiting.get(data)?.(); waiting.delete(data); };
      worker.onerror = () => { worker = null; waiting.forEach((done) => done()); waiting.clear(); };
    } catch {
      worker = null;
    }
  }
  return worker;
}

export const wait = (ms: number) => new Promise<void>((resolve) => {
  const timer = timerWorker();
  if (!timer) { setTimeout(resolve, ms); return; }
  waiting.set(++next, resolve);
  timer.postMessage([next, ms]);
});
