import { describe, expect, it } from 'vitest';
import { givesAway, pcmToFloat, spokenLang, toBase64 } from './assistant';

describe('voice audio conversion', () => {
  it('turns 16-bit little-endian audio into samples', () => {
    const bytes = new Uint8Array(new Int16Array([0, 16384, -32768]).buffer);
    expect(Array.from(pcmToFloat(toBase64(bytes)))).toEqual([0, 0.5, -1]);
  });
});

describe('answers that give the test away', () => {
  const point = 'Take your mouse over an argument of the function, and hold it there.';
  it.each([
    'The keyword used to filter rows in SQL is WHERE.',
    'It is near the function name.',
    'Arguments are in the brackets.',
    'Look at line 3.',
    "Move your cursor onto one of the values inside the function's brackets.",
    'आर्गुमेंट फंक्शन के नाम के साथ कोष्ठक में दिए गए नाम होते हैं।',
  ])('blocks: %s', (answer) => expect(givesAway(answer, point)).toBe(true));
  it.each([
    'An argument is a value that a function is given to work with.',
    "I can't tell you that, finding it is part of the test. I can explain what the question means.",
    'Place your mouse where the argument is.',
    'Put your mouse over an argument inside the function.',
    'ये मैं नहीं बता सकती, इसे ढूँढना टेस्ट का पार्ट है। मैं क्वेश्चन का मतलब समझा सकती हूँ।',
  ])('allows: %s', (answer) => expect(givesAway(answer, point)).toBe(false));
  it('allows words the instruction already uses', () => {
    expect(givesAway('You need to show the COUNT of rows.', 'Show the count of rows.')).toBe(false);
  });
});

describe('the language the student spoke', () => {
  it.each([
    ['क्या करना है?', 'hi'],
    ['1 minute mein samjha nahi kya karna tha?', 'hi'],
    ['argument matlab kya hota hai?', 'hi'],
    ['What does argument mean?', 'en'],
    ['Where is the function argument?', 'en'],
  ])('%s', (text, lang) => expect(spokenLang(text)).toBe(lang));
});
