// Voice help through Gemini Live. The API key stays on the server; we get a one-use token.
import type { Lang } from './steps';

export type AssistantEvents = {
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

const WORKLET = `
registerProcessor('pcm', class extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = []; }
  process(inputs) {
    const channel = inputs[0][0];
    if (channel) for (const v of channel) this.buffer.push(Math.max(-1, Math.min(1, v)) * 0x7fff);
    if (this.buffer.length >= 1600) this.port.postMessage(Int16Array.from(this.buffer.splice(0)));
    return true;
  }
});`;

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

export async function connectAssistant(stream: MediaStream, lang: Lang, events: AssistantEvents): Promise<Assistant> {
  if (!stream.getAudioTracks().length) throw new Error('No microphone');
  const reply = await fetch('/voice-token', { method: 'POST', signal: AbortSignal.timeout(10_000) });
  if (!reply.ok) throw new Error(`Voice token refused (${reply.status})`);
  const { token, model } = await reply.json();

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

  const session = await ai.live.connect({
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
        if (!closed) {
          console.error('Voice help closed:', event.code, event.reason);
          events.onClosed();
        }
      },
    },
  });

  const microphone = new AudioContext({ sampleRate: 16000 });
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
  await microphone.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const node = new AudioWorkletNode(microphone, 'pcm');
  node.port.onmessage = ({ data }: MessageEvent<Int16Array>) => {
    if (!listening || closed) return;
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
