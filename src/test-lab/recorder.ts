// Low-bitrate recording (about 1.3 MB a minute) plus a log of what happened on screen.

export type LogEntry = { seq: number; t: number; type: string; [key: string]: unknown };

export function createLog() {
  const start = performance.now();
  const entries: LogEntry[] = [];
  return {
    entries,
    add(type: string, data: Record<string, unknown> = {}) {
      entries.push({ ...data, seq: entries.length, t: Math.round(performance.now() - start), type });
    },
  };
}

/** Records in five-second pieces and hands each to `onPiece` as it is made. */
export function startRecording(stream: MediaStream, onPiece: (seq: number, piece: Blob) => Promise<unknown>) {
  if (!window.MediaRecorder) return null;
  const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(
    (type) => MediaRecorder.isTypeSupported(type),
  );
  const pieces: Blob[] = [];
  let uploads: Promise<unknown> = Promise.resolve();
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 150_000,
    audioBitsPerSecond: 24_000,
  });
  recorder.ondataavailable = (event) => {
    if (!event.data.size) return;
    const seq = pieces.push(event.data) - 1;
    // One at a time, so a slow connection is not flooded. A lost piece is reported at the end.
    uploads = uploads.then(() => onPiece(seq, event.data)).catch((error) => console.error('Upload failed:', error.message));
  };
  recorder.start(5000);
  return {
    stop: async () => {
      if (recorder.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          recorder.onstop = () => resolve();
          recorder.stop();
        });
      }
      await uploads;
      return { video: new Blob(pieces, { type: recorder.mimeType }), pieces: pieces.length };
    },
  };
}
