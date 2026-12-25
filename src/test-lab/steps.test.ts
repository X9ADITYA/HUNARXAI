import { describe, expect, it } from 'vitest';
import { asksToRepeat, heardPhrase, words } from './steps';

describe('code words', () => {
  it('are numbered the way the server numbers them', () => {
    const found = words('def total_sales(orders, city):', 1).filter((w) => w.pos);
    expect(found.map((w) => `${w.text}@${w.pos}`)).toEqual(['def@1:0', 'total_sales@1:4', 'orders@1:16', 'city@1:24']);
  });
});

describe('speech', () => {
  it.each(['can you please repeat', 'ki repeat karo', 'दोबारा बोलिए', 'phir se'])('repeats for %s', (s) => {
    expect(asksToRepeat(s)).toBe(true);
  });
  it('ignores other talk', () => expect(asksToRepeat('okay done')).toBe(false));
  it('matches a spoken phrase loosely', () => {
    expect(heardPhrase('my voice clear', 'My voice is clear.')).toBe(true);
    expect(heardPhrase('hello', 'My voice is clear.')).toBe(false);
    // Recognisers often leave out the Hindi dots.
    expect(heardPhrase('मेरी आवाज साफ हैं और में तैयार हूं', 'मेरी आवाज़ साफ़ है और मैं तैयार हूँ')).toBe(true);
  });
});
