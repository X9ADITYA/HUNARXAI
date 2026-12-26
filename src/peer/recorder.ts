// Records as short files that each play on their own.
import { wait } from './wait';

const VOICE = { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24_000 };
const VIDEO = { mimeType: 'video/webm;codecs=vp8,opus', audioBitsPerSecond: 24_000, videoBitsPerSecond: 120_000 };
const OVERLAP_MS = 120; // the next recorder is running before the last one stops

export const canRunTest = () =>
  Boolean(window.RTCPeerConnection && navigator.mediaDevices && window.MediaRecorder && MediaRecorder.isTypeSupported(VOICE.mimeType));

function createRecorder(options: MediaRecorderOptions) {
  const running = new Set<Promise<void>>();
  let current: MediaRecorder | null = null;

  async function next(tracks: MediaStreamTrack[], onFile: (file: Blob) => void) {
    const previous = current;
    current = null;
    try {
      const recorder = new MediaRecorder(new MediaStream(tracks), options);
      const ended = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
      recorder.ondataavailable = ({ data }) => { if (data.size) onFile(data); };
      recorder.start();
      running.add(ended);
      ended.then(() => running.delete(ended));
      current = recorder;
      if (previous) await wait(OVERLAP_MS);
    } finally {
      end(previous);
    }
  }

  const end = (recorder: MediaRecorder | null) => { if (recorder && recorder.state !== 'inactive') recorder.stop(); };

  function stop() {
    end(current);
    current = null;
  }

  return {
    /** Starts a new file, handed to `onFile` when complete, then ends the one before. */
    next,
    stop,
    /** Resolves when every file has been handed over. */
    async finish() {
      stop();
      await Promise.all(running);
    },
  };
}

export const voiceRecorder = () => createRecorder(VOICE);
export const videoRecorder = () => createRecorder(VIDEO);

export type SmallCamera = { track: MediaStreamTrack; stop: () => void };

// Runs in a worker: 320 px wide, ten pictures a second.
const SHRINK = `onmessage = ({ data }) => {
  let canvas, last = -Infinity;
  data.from.pipeThrough(new TransformStream({ transform(frame, out) {
    const timestamp = frame.timestamp;
    if (timestamp - last >= 95000) {
      last = timestamp;
      canvas ??= new OffscreenCanvas(320, Math.round(160 * frame.displayHeight / frame.displayWidth) * 2);
      canvas.getContext('2d').drawImage(frame, 0, 0, canvas.width, canvas.height);
      out.enqueue(new VideoFrame(canvas, { timestamp }));
    }
    frame.close();
  } })).pipeTo(data.to).catch(() => {});
}`;

/** A small copy of the camera for the recording; the call keeps the better picture. */
export async function shrinkCamera(camera: MediaStreamTrack): Promise<SmallCamera> {
  const copy = camera.clone();
  const { MediaStreamTrackProcessor: Processor, MediaStreamTrackGenerator: Generator } = window as any;
  // Chrome records a scaled copy at its full size, so the pictures are made smaller here.
  if (Processor && Generator) {
    const url = URL.createObjectURL(new Blob([SHRINK], { type: 'text/javascript' }));
    const worker = new Worker(url);
    const from = new Processor({ track: copy }).readable;
    const track = new Generator({ kind: 'video' });
    const to = track.writable;
    worker.postMessage({ from, to }, [from, to]);
    return { track, stop() { copy.stop(); track.stop(); worker.terminate(); URL.revokeObjectURL(url); } };
  }
  await copy.applyConstraints({ width: 320, height: 240, frameRate: 10 })
    .catch((error) => console.error('The camera copy could not be made smaller:', error));
  return { track: copy, stop: () => copy.stop() };
}
