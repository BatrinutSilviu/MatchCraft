import { describe, expect, it } from 'vitest';
import { brandStyle, contrast, readableOnTv } from './Brand';

describe('brand colour on the TV screen', () => {
  it('makes any colour readable', () => {
    for (const hex of ['#000000', '#0a1040', '#aa3377', '#0b8f5e', '#7a1010', '#ffffff']) {
      expect(contrast(readableOnTv(hex), '#1a271f')).toBeGreaterThanOrEqual(5);
    }
  });

  it('leaves bright colours alone', () => {
    expect(readableOnTv('#ffee00')).toBe('#ffee00');
  });

  it('only adjusts the colour in TV mode', () => {
    const at = (tv: boolean) => (brandStyle({ accent: '#aa3377' }, { tv }) as Record<string, string>)['--accent'];
    expect(at(false)).toBe('#aa3377');
    expect(at(true)).not.toBe('#aa3377');
  });
});
