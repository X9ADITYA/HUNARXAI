import { expect, it } from 'vitest';
import { TRANSLATIONS } from './translations';

it('has the same texts in English and Hindi', () => {
  expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(Object.keys(TRANSLATIONS.hi).sort());
});
