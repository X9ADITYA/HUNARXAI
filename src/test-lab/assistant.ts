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
  onRepeat: () => void;
  onTranscript: (who: 'student' | 'assistant', text: string) => void;
  /** What the student is working on right now. */
  context: () => Record<string, unknown>;
  onClosed: () => void;
};

export type Assistant = {
  setListening: (on: boolean) => void;
  stopTalking: () => void;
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

export async function connectAssistant(
  stream: MediaStream,
  lang: Lang,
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
  let listening = false;
  let turnDone = true;
  // It looked up the instruction and has not spoken yet. Gemini ends a turn at that point.
  let awaitingAnswer = false;
  let closed = false;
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
              call.name === 'get_current_instruction' ? { ...events.context(), pageLanguage: lang } : { ok: true };
            session.sendToolResponse({ functionResponses: [{ id: call.id, name: call.name, response }] });
            if (call.name === 'get_current_instruction') awaitingAnswer = true;
            if (call.name === 'repeat_instruction') events.onRepeat();
            if (call.name === 'ignore_speech') events.onQuiet();
          }
        }
        const content = message.serverContent;
        if (!content) return;
        if (content.inputTranscription?.text) {
          heard += content.inputTranscription.text;
          turnDone = false;
          events.onHeard(heard.trim());
        }
        if (content.outputTranscription?.text) said += content.outputTranscription.text;
        for (const part of content.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            turnDone = false;
            awaitingAnswer = false;
            events.onAnswering();
            play(part.inlineData.data);
          }
        }
        if (content.interrupted) stopTalking();
        if (content.turnComplete && !awaitingAnswer) {
          turnDone = true;
          flush();
          quietIfFinished();
        }
      },
      onerror: (error) => console.error('Voice help error:', error.message),
      onclose: (event) => {
        refused(new Error(`Voice help refused: ${event.code} ${event.reason}`));
        if (!closed && live) {
          console.error('Voice help closed:', event.code, event.reason);
          events.onClosed();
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
  node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
    if (!listening || closed) return;
    const level = loudness(data);
    if (level > Math.max(0.015, room * 3)) {
      if (++loud >= 3) events.onSound();
    } else {
      loud = 0;
      room = room * 0.95 + level * 0.05;
    }
    session.sendRealtimeInput({
      audio: { data: toBase64(new Uint8Array(data.buffer)), mimeType: 'audio/pcm;rate=16000' },
    });
  };
  microphone.createMediaStreamSource(stream).connect(node);

  return {
    setListening(on) {
      if (listening && !on && !closed) session.sendRealtimeInput({ audioStreamEnd: true });
      listening = on;
    },
    stopTalking,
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
