import { describe, expect, it } from 'vitest';
import { pcmToFloat, toBase64 } from './assistant';

describe('voice audio conversion', () => {
  it('turns 16-bit little-endian audio into samples', () => {
    const bytes = new Uint8Array(new Int16Array([0, 16384, -32768]).buffer);
    expect(Array.from(pcmToFloat(toBase64(bytes)))).toEqual([0, 0.5, -1]);
  });
});
