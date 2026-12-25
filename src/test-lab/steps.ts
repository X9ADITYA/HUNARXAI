// The spoken micro-actions of the live test.
// Checks run in the browser for now; scoring must move to the server before real use.

export type Lang = 'en' | 'hi';
export type Text = Record<Lang, string>;

export type Step =
  | { id: string; kind: 'point'; target: 'param' | 'total'; seconds: number; prompt: Text }
  | { id: string; kind: 'edit'; check: (code: string) => boolean; seconds: number; prompt: Text };

export const FUNCTION_NAME = 'total_sales';
export const PARAMS = ['orders', 'city'];

export const SHOWN_CODE = `def total_sales(orders, city):
    total = 0
    for order in orders:
        if order["city"] == city:
            total += order["amount"]
    return total
`;

export const MAX_REPEATS = 3;

/** Removes comments and string contents, so only real identifiers are left. */
function bare(code: string): string {
  return code.replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1/g, '""').replace(/#.*$/gm, '');
}

function paramsOf(code: string): string[] | null {
  const match = bare(code).match(new RegExp(`def\\s+${FUNCTION_NAME}\\s*\\(([^)]*)\\)\\s*:`));
  if (!match) return null;
  return match[1].split(',').map((name) => name.trim()).filter(Boolean);
}

export function renamed(code: string, from: string, to: string): boolean {
  const params = paramsOf(code);
  const word = (name: string) => new RegExp(`\\b${name}\\b`);
  const body = bare(code);
  return Boolean(params?.includes(to)) && !word(from).test(body) && (body.match(new RegExp(`\\b${to}\\b`, 'g'))?.length ?? 0) > 1;
}

export function argumentsRemoved(code: string): boolean {
  return paramsOf(code)?.length === 0;
}

const NEW_NAMES = ['town', 'place', 'area'];

export function buildSteps(random: () => number = Math.random): Step[] {
  const newName = NEW_NAMES[Math.floor(random() * NEW_NAMES.length)];
  const steps: Step[] = [
    {
      id: 'point-param',
      kind: 'point',
      target: 'param',
      seconds: 5,
      prompt: {
        en: 'Take your mouse over an argument of the function, and hold it there.',
        hi: 'अपना माउस फ़ंक्शन के किसी आर्ग्युमेंट पर ले जाइए और वहीं रोकिए।',
      },
    },
    {
      id: 'point-total',
      kind: 'point',
      target: 'total',
      seconds: 5,
      prompt: {
        en: 'Now point at the line that adds to the total.',
        hi: 'अब उस लाइन पर माउस ले जाइए जो टोटल में जोड़ती है।',
      },
    },
    {
      id: 'rename',
      kind: 'edit',
      check: (code) => renamed(code, 'city', newName),
      seconds: 30,
      prompt: {
        en: `Rename the argument city to ${newName}, everywhere it is used.`,
        hi: `आर्ग्युमेंट city का नाम बदलकर ${newName} कीजिए, हर उस जगह जहाँ वह इस्तेमाल हुआ है।`,
      },
    },
    {
      id: 'remove-args',
      kind: 'edit',
      check: argumentsRemoved,
      seconds: 20,
      prompt: {
        en: 'Now remove all the arguments from inside the function brackets.',
        hi: 'अब फ़ंक्शन के ब्रैकेट के अंदर से सारे आर्ग्युमेंट हटा दीजिए।',
      },
    },
  ];
  return steps;
}

const REPEAT = /\brepeat\b|once more|say (that |it )?again|dobara|dubara|phir se|fir se|रिपीट|दोबारा|दुबारा|फिर से/i;

export function asksToRepeat(transcript: string): boolean {
  return REPEAT.test(transcript);
}

/** True when at least half of the phrase's words were heard. */
export function heardPhrase(transcript: string, phrase: string): boolean {
  const words = (s: string) => s.toLowerCase().replace(/[.,!?।]/g, ' ').split(/\s+/).filter(Boolean);
  const heard = new Set(words(transcript));
  const wanted = words(phrase);
  return wanted.filter((w) => heard.has(w)).length * 2 >= wanted.length;
}
