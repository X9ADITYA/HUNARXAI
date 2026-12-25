// Voice help through Gemini Live. The API key stays on the server; we get a one-use token.
import type { Lang } from './steps';
import { PCM_WORKLET } from './pcm';
import { loudness } from './voice';

export type AssistantEvents = {
  /** Someone is making a speech-like sound; the words arrive about a second later. */
  onSound: () => void;
  /** The student started saying something. */
  onHeard: (text: string) => void;
  /** The assistant began speaking an answer. */
  onAnswering: () => void;
  /** It finished (or decided the speech was not for it). */
  onQuiet: () => void;
  onTranscript: (who: 'student' | 'assistant', text: string) => void;
  /** The answer so far, while it is still being spoken. */
  onSaying: (text: string) => void;
  /** The answer gave something away and was cut off. */
  onBlocked: (text: string) => void;
  /** What the student is working on right now. */
  context: () => Record<string, unknown>;
  onClosed: (reason: string) => void;
};

export type Assistant = {
  /** Without this it explains the step it last looked up, not the current one. */
  setInstruction: (text: string) => void;
  setListening: (on: boolean) => void;
  stopTalking: () => void;
  /** How much of the answer has been heard so far, 0 to 1, to time the subtitles. */
  spokenShare: () => number;
  close: () => void;
};

export function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  return btoa(text);
}

export function pcmToFloat(base64: string): Float32Array<ArrayBuffer> {
  const raw = atob(base64);
  const out = new Float32Array(raw.length >> 1);
  for (let i = 0; i < out.length; i++) {
    const value = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
    out[i] = (value >= 0x8000 ? value - 0x10000 : value) / 0x8000;
  }
  return out;
}

// The rules tell the helper never to say these. Models slip, so the page checks too.
const GIVEAWAYS = [
  /\b(WHERE|ORDER BY|GROUP BY|HAVING|SELECT|FROM|LIMIT|DESC|ASC|COUNT|SUM|AVG|JOIN|DISTINCT)\b/, // SQL as code, not "where"
  /\b(bracket|brackets|parenthesis|parentheses|colon|indentation|def|keyword is)\b/i,
  /\bline (number )?(\d+|one|two|three|four|five|six)\b/i,
  /\b(first|second|third|fourth|last) line\b/i,
  /\b(next to|right after|just after|near|beside|inside) the\b/i,
  /कोष्ठक|ब्रैकेट|पहली लाइन|दूसरी लाइन|तीसरी लाइन|आखिरी लाइन|नाम के (पास|बाद|साथ|आगे)/,
];

const HINGLISH = /\b(kya|kahan|kaha|kaise|hai|hain|nahi|nahin|mujhe|matlab|karna|kar|batao|samjha|samajh|yeh|woh|wo|aur|mein|haan|ka|ki|ko|par)\b/gi;

/** Hindi in either script. One stray word is not enough when it is written in English letters. */
export function spokenLang(text: string): Lang {
  return /[\u0900-\u097f]/.test(text) || (text.match(HINGLISH)?.length ?? 0) >= 2 ? 'hi' : 'en';
}

/** True if an answer gives something away that the instruction itself does not say. */
export function givesAway(answer: string, instruction: string): boolean {
  return GIVEAWAYS.some((pattern) => {
    const found = answer.match(pattern);
    return !!found && !instruction.toLowerCase().includes(found[0].toLowerCase());
  });
}

export async function connectAssistant(
  stream: MediaStream,
  getToken: () => Promise<{ token: string; model: string }>,
  events: AssistantEvents,
): Promise<Assistant> {
  if (!stream.getAudioTracks().length) throw new Error('No microphone');
  const { token, model } = await getToken();

  const { GoogleGenAI, Modality } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: 'v1beta' } });

  const speaker = new AudioContext({ sampleRate: 24000 });
  const playing = new Set<AudioBufferSourceNode>();
  let playAt = 0;
  let answerFrom = 0; // when the current answer started playing
  let listening = false;
  let turnDone = true;
  // It looked up the instruction and has not spoken yet. Gemini ends a turn at that point.
  let awaitingAnswer = false;
  let closed = false;
  // The step ended during an answer: the rest of it must not play over the next instruction.
  let dropping = false;
  let instruction = '';
  let heard = '';
  let said = '';

  const quietIfFinished = () => {
    if (turnDone && !playing.size) events.onQuiet();
  };
  const stopTalking = () => {
    playing.forEach((source) => {
      source.onended = null;
      source.stop();
    });
    playing.clear();
    playAt = 0;
  };
  const play = (base64: string) => {
    const samples = pcmToFloat(base64);
    if (!samples.length) return;
    const buffer = speaker.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);
    const source = speaker.createBufferSource();
    source.buffer = buffer;
    source.connect(speaker.destination);
    playAt = Math.max(playAt, speaker.currentTime);
    if (!playing.size && !said) answerFrom = playAt;
    source.start(playAt);
    playAt += buffer.duration;
    playing.add(source);
    source.onended = () => {
      playing.delete(source);
      quietIfFinished();
    };
  };
  const flush = () => {
    if (heard.trim()) events.onTranscript('student', heard.trim());
    if (said.trim()) events.onTranscript('assistant', said.trim());
    heard = said = '';
  };

  let refused = (_: Error) => {};
  const refusal = new Promise<never>((_, reject) => { refused = reject; });
  refusal.catch(() => {}); // reported below
  let live = false;

  const connecting = ai.live.connect({
    model,
    // The token already fixes the instructions and tools.
    config: { responseModalities: [Modality.AUDIO] },
    callbacks: {
      onmessage: (message) => {
        const calls = message.toolCall?.functionCalls;
        if (calls) {
          for (const call of calls) {
            const response =
              call.name === 'get_current_instruction' ? events.context() : { ok: true };
            session.sendToolResponse({ functionResponses: [{ id: call.id, name: call.name, response }] });
            if (call.name === 'get_current_instruction') awaitingAnswer = true;
            if (call.name === 'ignore_speech') events.onQuiet();
          }
        }
        const content = message.serverContent;
        if (!content) return;
        if (content.inputTranscription?.text) {
          heard += content.inputTranscription.text;
          dropping = false;
          turnDone = false;
          events.onHeard(heard.trim());
        }
        if (content.outputTranscription?.text && !dropping) {
          said += content.outputTranscription.text;
          if (givesAway(said, instruction)) {
            events.onBlocked(said.trim());
            said = '';
            stopTalking();
            dropping = true;
            turnDone = true;
            events.onQuiet();
          } else {
            events.onSaying(said.trim());
          }
        }
        for (const part of content.modelTurn?.parts ?? []) {
          if (part.inlineData?.data && !dropping) {
            turnDone = false;
            awaitingAnswer = false;
            events.onAnswering();
            play(part.inlineData.data);
          }
        }
        if (content.interrupted) stopTalking();
        if (content.turnComplete && !awaitingAnswer) {
          turnDone = true;
          dropping = false;
          flush();
          quietIfFinished();
        }
      },
      onerror: (error) => console.error('Voice help error:', error.message),
      onclose: (event) => {
        refused(new Error(`Voice help refused: ${event.code} ${event.reason}`));
        if (!closed && live) {
          console.error('Voice help closed:', event.code, event.reason);
          closed = true;
          events.onClosed(`${event.code} ${event.reason}`.slice(0, 200));
        }
      },
    },
  });

  // When the free allowance is used up, the connection opens and is then closed,
  // and the library would wait for ever.
  let session: Awaited<typeof connecting>;
  try {
    session = await Promise.race([
      connecting,
      refusal,
      new Promise<never>((_, no) => setTimeout(no, 6000, new Error('Voice help did not answer'))),
    ]);
  } catch (error) {
    closed = true;
    speaker.close();
    connecting.then((late) => late.close(), () => {});
    throw error;
  }
  live = true;

  const microphone = new AudioContext({ sampleRate: 16000 });
  const url = URL.createObjectURL(new Blob([PCM_WORKLET], { type: 'application/javascript' }));
  await microphone.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const node = new AudioWorkletNode(microphone, 'pcm');
  let room = 0.01; // how loud this room is when nobody speaks
  let loud = 0;
  const send = (data: Int16Array) => session.sendRealtimeInput({
    audio: { data: toBase64(new Uint8Array(data.buffer as ArrayBuffer)), mimeType: 'audio/pcm;rate=16000' },
  });
  // The last 5 seconds before listening starts: students also ask while the question is being read out.
  let early: { data: Int16Array; level: number }[] = [];
  node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
    if (closed) return;
    const level = loudness(data);
    if (!listening) {
      early = [...early, { data, level }].slice(-50);
      return;
    }
    if (level > Math.max(0.015, room * 3)) {
      if (++loud >= 3) events.onSound();
    } else {
      loud = 0;
      room = room * 0.95 + level * 0.05;
    }
    send(data);
  };
  microphone.createMediaStreamSource(stream).connect(node);

  return {
    setInstruction(text) {
      instruction = text;
      if (closed) return;
      session.sendClientContent({
        turns: [{ role: 'user', parts: [{ text: `[The test moved on. The instruction is now: "${text}"]` }] }],
        turnComplete: false,
      });
    },
    setListening(on) {
      if (listening && !on && !closed) session.sendRealtimeInput({ audioStreamEnd: true });
      if (on && !listening && !closed) {
        const isLoud = ({ level }: { level: number }) => level > Math.max(0.015, room * 3);
        if (early.filter(isLoud).length >= 4) {
          early.slice(Math.max(0, early.findIndex(isLoud) - 2)).forEach(({ data }) => send(data));
          events.onSound();
        }
        early = [];
        dropping = false;
      }
      listening = on;
    },
    stopTalking() {
      dropping = !turnDone;
      flush();
      stopTalking();
    },
    spokenShare: () => {
      const length = playAt - answerFrom;
      return length > 0 ? Math.min(1, Math.max(0, (speaker.currentTime - answerFrom) / length)) : 0;
    },
    close() {
      closed = true;
      listening = false;
      flush();
      stopTalking();
      node.disconnect();
      microphone.close();
      speaker.close();
      session.close();
    },
  };
}
