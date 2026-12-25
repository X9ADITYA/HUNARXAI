// Low-bitrate recording (about 1.3 MB a minute) plus a log of what happened on screen.

export type LogEntry = { t: number; type: string; [key: string]: unknown };

export function createLog() {
  const start = performance.now();
  const entries: LogEntry[] = [];
  return {
    entries,
    add(type: string, data: Record<string, unknown> = {}) {
      entries.push({ t: Math.round(performance.now() - start), type, ...data });
    },
  };
}

export function startRecording(stream: MediaStream) {
  if (!window.MediaRecorder) return null;
  const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(
    (type) => MediaRecorder.isTypeSupported(type),
  );
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 150_000,
    audioBitsPerSecond: 24_000,
  });
  recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
  recorder.start(5000);
  return {
    stop: () =>
      new Promise<Blob>((resolve) => {
        const done = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
        if (recorder.state === 'inactive') return done();
        recorder.onstop = done;
        recorder.stop();
      }),
  };
}
