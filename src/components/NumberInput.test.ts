import { describe, expect, it } from 'vitest';
import { clampNumber, cleanNumber } from './NumberInput';

describe('number input helpers', () => {
  it('keeps digits only', () => {
    expect(cleanNumber('12')).toBe('12');
    expect(cleanNumber('a1b2')).toBe('12');
    expect(cleanNumber('')).toBe('');
  });

  it('drops the fraction in whole-number fields instead of merging it', () => {
    expect(cleanNumber('2.5')).toBe('2');
    expect(cleanNumber('2,5')).toBe('2');
  });

  it('accepts a dot or a comma in decimal fields', () => {
    expect(cleanNumber('0,5', true)).toBe('0.5');
    expect(cleanNumber('2.', true)).toBe('2.');
    expect(cleanNumber('.5', true)).toBe('0.5');
    expect(cleanNumber('1.2.3', true)).toBe('1.23');
  });

  it('clamps to the limits', () => {
    expect(clampNumber(99, 1, 16)).toBe(16);
    expect(clampNumber(0, 1)).toBe(1);
    expect(clampNumber(8, 1, 16)).toBe(8);
  });
});
