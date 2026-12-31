// Small pure parts of "Teach the AI" (contracts/teach-ai.md).

export const STEPS = [
  { n: 1, title: 'What it does', hint: 'Say in your own words what this code is for.' },
  { n: 2, title: 'Walk through the code', hint: 'Go line by line. Highlight the part you are talking about.' },
  { n: 3, title: 'Run it and show an edge case', hint: 'Press Run, then try an unusual input and explain what happens.' },
];

export type TeachEvent = { t: number; type: 'pointer' | 'select' | 'code' | 'notes' | 'run' | 'step'; data: Record<string, unknown> };

/** The code cut around the highlight, so the highlight can be drawn behind the editor. */
export function highlightParts(code: string, start: number, end: number): [string, string, string] {
  const from = Math.min(Math.max(start, 0), code.length);
  const to = Math.min(Math.max(end, from), code.length);
  return [code.slice(0, from), code.slice(from, to), code.slice(to)];
}

/** The code line (from 1) under the mouse. `top` is the distance from the editor's upper edge; nothing when no line is there. */
export function lineAt(top: number, scrollTop: number, padding: number, lineHeight: number, lines: number): number | undefined {
  const line = Math.floor((top + scrollTop - padding) / lineHeight) + 1;
  return line >= 1 && line <= lines ? line : undefined;
}

/** Keeps the newest end of long program output. */
export const tail = (text: string, most = 4000) => (text.length > most ? text.slice(-most) : text);
