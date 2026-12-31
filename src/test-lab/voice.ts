// Spoken instructions, recorded ahead with Gemini (scripts/make_audio.py). The
// browser's own speech voices are never used: without a recording, the text stays
// on screen for as long as reading it takes.
import type { Lang } from './steps';
import { PCM_WORKLET } from './pcm';

const ready = new Map<string, Promise<string | null>>();
// The host lets browsers keep a recording for a year, and its name depends only on the
// sentence. Raise this after recording a sentence again, or they keep the old sound.
const TAKE = 2;
let playing: { audio: HTMLAudioElement; end: () => void } | null = null;

/** The file name make_audio.py gives this sentence. */
export async function audioName(lang: Lang, text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${lang}:${text}`));
  return [...new Uint8Array(hash)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('') + '.mp3';
}

/** Fetches a recording early, so a slow network does not delay the instruction. */
export function preload(text: string, lang: Lang): Promise<string | null> {
  const key = `${lang}:${text}`;
  if (!ready.has(key)) {
    ready.set(key, (async () => {
      const reply = await fetch(`${import.meta.env.BASE_URL}audio/${await audioName(lang, text)}?v=${TAKE}`);
      // A single-page host answers a missing file with its HTML page.
      if (!reply.ok || !reply.headers.get('content-type')?.startsWith('audio/')) throw new Error('no recording');
      return URL.createObjectURL(await reply.blob());
    })().catch((error) => {
      console.error('Instruction audio is missing:', text, error.message);
      ready.delete(key);
      return null;
    }));
  }
  return ready.get(key)!;
}

/** Plays the text and resolves when it ends. Never hangs. */
export async function speak(text: string, lang: Lang): Promise<void> {
  stopSpeaking();
  let cancelled = false;
  const readingTime = 1500 + text.length * 60;
  await new Promise<void>((resolve) => {
    const audio = new Audio();
    const end = () => {
      cancelled = true;
      audio.pause();
      if (playing?.audio === audio) playing = null;
      resolve();
    };
    playing = { audio, end };
    Promise.race([preload(text, lang), new Promise<null>((r) => setTimeout(r, 5000, null))]).then((url) => {
      if (cancelled) return;
      if (!url) return void setTimeout(end, readingTime);
      audio.src = url;
      audio.onended = audio.onerror = end;
      setTimeout(end, 20_000);
      audio.play().catch(() => setTimeout(end, readingTime));
    });
  });
}

export function stopSpeaking() {
  playing?.end();
}

export function toWav(samples: Int16Array, rate = 16000): Blob {
  const head = new DataView(new ArrayBuffer(44));
  const text = (at: number, value: string) => [...value].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  const size = samples.length * 2;
  text(0, 'RIFF'); head.setUint32(4, 36 + size, true); text(8, 'WAVEfmt ');
  head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true);
  head.setUint16(32, 2, true); head.setUint16(34, 16, true);
  text(36, 'data'); head.setUint32(40, size, true);
  return new Blob([head, samples as Int16Array<ArrayBuffer>], { type: 'audio/wav' });
}

/** One spoken sentence as a WAV file, ending at a pause; null if nobody spoke. */
export async function recordSentence(stream: MediaStream, signal: AbortSignal): Promise<Blob | null> {
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const url = URL.createObjectURL(new Blob([PCM_WORKLET], { type: 'application/javascript' }));
    await context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(context, 'pcm');
    const pieces: Int16Array[] = [];
    let spoken = 0;
    let quiet = 0;
    await new Promise<void>((resolve) => {
      signal.addEventListener('abort', () => resolve(), { once: true });
      if (signal.aborted) resolve();
      node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => { // about ten a second
        pieces.push(data);
        if (loudness(data) > 0.015) { spoken++; quiet = 0; } else quiet++;
        if ((spoken >= 5 && quiet >= 12) || pieces.length >= 100) resolve();
      };
      context.createMediaStreamSource(stream).connect(node);
    });
    if (signal.aborted || spoken < 5) return null;
    const all = new Int16Array(pieces.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const piece of pieces) { all.set(piece, at); at += piece.length; }
    return toWav(all);
  } finally {
    context.close();
  }
}

const QUIET_PIECES = 45; // four and a half seconds of silence after speaking end the answer

/** The answer to an oral question. Ends by itself after a long silence, at the time limit, or on `finish`. */
export async function recordAnswer(
  stream: MediaStream, seconds: number,
  { stop, finish, onLevel }: { stop: AbortSignal; finish: AbortSignal; onLevel: (level: number) => void },
): Promise<Blob> {
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const url = URL.createObjectURL(new Blob([PCM_WORKLET], { type: 'application/javascript' }));
    await context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(context, 'pcm');
    const pieces: Int16Array[] = [];
    let spoken = 0;
    let quiet = 0;
    await new Promise<void>((resolve) => {
      for (const signal of [stop, finish]) {
        signal.addEventListener('abort', () => resolve(), { once: true });
        if (signal.aborted) resolve();
      }
      setTimeout(resolve, seconds * 1000);
      node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
        pieces.push(data);
        const level = loudness(data);
        onLevel(level);
        if (level > 0.015) { spoken++; quiet = 0; } else quiet++;
        if (spoken >= 5 && quiet >= QUIET_PIECES) resolve();
      };
      context.createMediaStreamSource(stream).connect(node);
    });
    const all = new Int16Array(pieces.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const piece of pieces) { all.set(piece, at); at += piece.length; }
    return toWav(all);
  } finally {
    context.close();
  }
}

/** 0 to 1. */
export function loudness(samples: Int16Array): number {
  let sum = 0;
  for (const v of samples) sum += v * v;
  return Math.sqrt(sum / (samples.length || 1)) / 0x8000;
}
