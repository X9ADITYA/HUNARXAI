// Shared pieces of the live test. The server issues the steps and checks every answer.

export type Lang = 'en' | 'hi';
export type Text = Record<Lang, string>;
export type OralLink = { from: string; to: string; curved: boolean };
export type Picture = { width: number; height: number; boxes: { id: string; x: number; y: number; text: string }[]; links: OralLink[] };
export type Step = {
  id: string; kind: 'point' | 'edit' | 'oral'; seconds: number; prompt: Text; cue?: string;
  /** Oral questions only: the picture, and the question in pieces with the boxes each one points at. */
  visual?: Picture; say?: (Text & { on: string[]; link?: OralLink })[];
};

/** Oral tests are known by their name before the server has sent the questions. */
export const isOral = (testId: string | null | undefined): boolean => !!testId?.startsWith('oral-');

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

/** A chosen word: `line` and `col` are where the mouse was, `target` is the word the server is asked about. */
export type Place = { line: number; col: number; target: string };

/** The place of the word nearest to a column of a code line, or null on a line without words. */
export function nearestWord(line: string, number: number, column: number): string | null {
  let best: string | null = null;
  let least = Infinity;
  for (const { text, pos } of words(line, number)) {
    if (!pos) continue;
    const start = Number(pos.split(':')[1]);
    const away = Math.max(start - column, column - (start + text.length), 0);
    if (away < least) [best, least] = [pos, away];
  }
  return best;
}

/** What counts when the time is up without Submit: the selected word, else the one under the mouse. */
export const answerAtEnd = (selected: Place | null, under: Place | null): Place | null => selected ?? under;

/** True when at least half of the phrase's words were heard. */
export function heardPhrase(transcript: string, phrase: string): boolean {
  const words = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u093c\u0901\u0902]/g, '').replace(/[.,!?।]/g, ' ').split(/\s+/).filter(Boolean);
  const heard = new Set(words(transcript));
  const wanted = words(phrase);
  return wanted.filter((w) => heard.has(w)).length * 2 >= wanted.length;
}
