// Speech in and out, using what the browser provides. Every use has an on-screen fallback.
import type { Lang } from './steps';

const locale = (lang: Lang) => (lang === 'hi' ? 'hi-IN' : 'en-IN');

/** Speaks the text and resolves when it ends. Never hangs if the browser stays silent. */
export function speak(text: string, lang: Lang): Promise<void> {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth) return void setTimeout(resolve, 1500);
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale(lang);
    const limit = setTimeout(resolve, 2500 + text.length * 90);
    utterance.onend = utterance.onerror = () => {
      clearTimeout(limit);
      resolve();
    };
    synth.speak(utterance);
  });
}

export const stopSpeaking = () => window.speechSynthesis?.cancel();

const Recognition = () => (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;

export const canListen = () => Boolean(Recognition());

/** Listens until the returned function is called. */
export function listen(lang: Lang, onText: (text: string) => void): () => void {
  const Engine = Recognition();
  if (!Engine) return () => {};
  let stopped = false;
  const rec = new Engine();
  rec.lang = locale(lang);
  rec.continuous = true;
  rec.interimResults = true;
  rec.onresult = (event: any) => {
    let text = '';
    for (let i = event.resultIndex; i < event.results.length; i++) text += `${event.results[i][0].transcript} `;
    if (!stopped) onText(text.trim());
  };
  rec.onerror = (event: any) => {
    if (event.error === 'not-allowed' || event.error === 'network') stopped = true;
  };
  rec.onend = () => {
    if (!stopped) {
      try { rec.start(); } catch { /* already restarting */ }
    }
  };
  try { rec.start(); } catch { return () => {}; }
  return () => {
    stopped = true;
    rec.abort();
  };
}
