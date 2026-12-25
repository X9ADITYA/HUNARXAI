// Shared pieces of the live test. The server issues the steps and checks every answer.

export type Lang = 'en' | 'hi';
export type Text = Record<Lang, string>;
export type Step = { id: string; kind: 'point' | 'edit'; seconds: number; prompt: Text };

export const MAX_REPEATS = 3;

/** A code line in pieces, each word with the "line:column" the server knows it by. */
export function words(line: string, number: number): { text: string; pos: string | null }[] {
  let column = 0;
  return line.split(/(\w+)/).filter(Boolean).map((text) => {
    const piece = { text, pos: /^\w+$/.test(text) ? `${number}:${column}` : null };
    column += text.length;
    return piece;
  });
}

const REPEAT = /\brepeat\b|once more|say (that |it )?again|dobara|dubara|phir se|fir se|रिपीट|दोबारा|दुबारा|फिर से/i;

export function asksToRepeat(transcript: string): boolean {
  return REPEAT.test(transcript);
}

/** True when at least half of the phrase's words were heard. */
export function heardPhrase(transcript: string, phrase: string): boolean {
  const words = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u093c\u0901\u0902]/g, '').replace(/[.,!?।]/g, ' ').split(/\s+/).filter(Boolean);
  const heard = new Set(words(transcript));
  const wanted = words(phrase);
  return wanted.filter((w) => heard.has(w)).length * 2 >= wanted.length;
}
