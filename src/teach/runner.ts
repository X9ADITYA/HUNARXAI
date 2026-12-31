// Runs the student's code in a Web Worker in this browser only. A run that takes too long is stopped.

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';

const JS_WORKER = `
const show = (value) => { if (typeof value === 'string') return value; try { return JSON.stringify(value) ?? String(value); } catch { return String(value); } };
const print = (...values) => postMessage({ out: values.map(show).join(' ') + '\\n' });
console.log = console.info = console.warn = console.error = print;
onmessage = async ({ data }) => {
  postMessage({ ready: true });
  try {
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
    await new AsyncFunction(data)();
  } catch (error) { print(String(error)); }
  postMessage({ done: true });
};`;

const PY_WORKER = `
importScripts('${PYODIDE}pyodide.js');
const loading = loadPyodide({ indexURL: '${PYODIDE}' });
onmessage = async ({ data }) => {
  let python;
  try { python = await loading; } catch { postMessage({ out: 'Python could not be loaded. Check your internet connection.\\n', done: true, broken: true }); return; }
  postMessage({ ready: true });
  const write = { batched: (line) => postMessage({ out: line + '\\n' }) };
  python.setStdout(write);
  python.setStderr(write);
  const globals = python.toPy({ __name__: '__main__' });
  try { await python.runPythonAsync(data, { globals }); } catch (error) { postMessage({ out: String(error.message) }); }
  globals.destroy();
  postMessage({ done: true });
};`;

export function createRunner(language: 'python' | 'javascript') {
  let worker: Worker | null = null;
  const stop = () => { worker?.terminate(); worker = null; };
  const run = (code: string) => new Promise<string>((resolve) => {
    if (!worker) {
      const url = URL.createObjectURL(new Blob([language === 'python' ? PY_WORKER : JS_WORKER], { type: 'text/javascript' }));
      worker = new Worker(url);
      URL.revokeObjectURL(url);
    }
    let output = '';
    let timer: ReturnType<typeof setTimeout>;
    const end = (note: string, kill: boolean) => {
      clearTimeout(timer);
      if (kill) stop();
      resolve(output + note || '(no output)');
    };
    const limit = (ms: number, note: string) => { clearTimeout(timer); timer = setTimeout(() => end(note, true), ms); };
    // The first Python run downloads Pyodide, so loading has its own, longer limit.
    limit(60_000, 'Could not start the code runner.');
    worker.onmessage = ({ data }) => {
      if (data.ready) limit(5000, '\nStopped: the code ran for more than 5 seconds.');
      if (data.out && output.length < 20_000) output += data.out;
      // A JavaScript worker is thrown away, so one run cannot change the next.
      if (data.done) end('', language === 'javascript' || Boolean(data.broken));
    };
    worker.onerror = (event) => { event.preventDefault(); end('The code runner failed. Check your internet connection and try again.', true); };
    worker.postMessage(code);
  });
  return { run, stop };
}
