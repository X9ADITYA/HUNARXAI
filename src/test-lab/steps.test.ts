import { describe, expect, it } from 'vitest';
import { answerAtEnd, heardPhrase, nearestWord, words } from './steps';

describe('code words', () => {
  it('are numbered the way the server numbers them', () => {
    const found = words('def total_sales(orders, city):', 1).filter((w) => w.pos);
    expect(found.map((w) => `${w.text}@${w.pos}`)).toEqual(['def@1:0', 'total_sales@1:4', 'orders@1:16', 'city@1:24']);
  });
});

describe('a click beside a word', () => {
  const line = '            total += order["amount"]';
  it.each([
    [2, '5:12'], // in the indent
    [14, '5:12'], // on the word itself
    [18, '5:12'],
    [20.4, '5:21'], // between two words, nearer to the second
    [80, '5:28'], // far to the right
  ])('at column %s means the nearest word', (column, pos) => expect(nearestWord(line, 5, column)).toBe(pos));
  it('means nothing on a line without words', () => expect(nearestWord('  );', 7, 1)).toBeNull());
});

describe('when the time is up', () => {
  const selected = { line: 0.5, col: 17, target: '1:16' };
  const under = { line: 4.5, col: 13, target: '5:12' };
  it('sends the selected word, wherever the mouse is', () => expect(answerAtEnd(selected, under)).toBe(selected));
  it('sends the word under the mouse if nothing was selected', () => expect(answerAtEnd(null, under)).toBe(under));
  it('sends nothing if there is neither', () => expect(answerAtEnd(null, null)).toBeNull());
});

describe('speech', () => {
  it('matches a spoken phrase loosely', () => {
    expect(heardPhrase('my voice clear', 'My voice is clear.')).toBe(true);
    expect(heardPhrase('hello', 'My voice is clear.')).toBe(false);
    // Recognisers often leave out the Hindi dots.
    expect(heardPhrase('मेरी आवाज साफ हैं और में तैयार हूं', 'मेरी आवाज़ साफ़ है और मैं तैयार हूँ')).toBe(true);
  });
});
