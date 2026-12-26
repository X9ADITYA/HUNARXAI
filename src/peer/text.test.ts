import { expect, it } from 'vitest';
import { REPORT, TEXT } from './text';

const shape = (value: unknown): unknown =>
  Array.isArray(value) ? value.length : value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
    : typeof value;

it('has every student text in both languages', () => {
  expect(shape(TEXT.hi)).toEqual(shape(TEXT.en));
  expect(shape(REPORT.hi)).toEqual(shape(REPORT.en));
});
