import { describe, expect, it } from 'vitest';
import { OPPORTUNITIES } from './platformData';
import { localizeOpportunity, TRANSLATIONS } from './translations';

describe('opportunity Hindi copy', () => {
  it('keeps the English and Hindi interface keys aligned', () => {
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(
      Object.keys(TRANSLATIONS.hi).sort()
    );
  });

  it('provides Hindi card text for every job and internship', () => {
    for (const opportunity of OPPORTUNITIES) {
      const localized = localizeOpportunity(opportunity, 'hi');
      expect(localized.title).not.toBe(opportunity.title);
      expect(localized.summary).not.toBe(opportunity.summary);
      expect(localized.location).not.toBe(opportunity.location);
    }
  });

  it('keeps the original copy in English', () => {
    const opportunity = OPPORTUNITIES[0];
    expect(localizeOpportunity(opportunity, 'en')).toBe(opportunity);
  });
});
