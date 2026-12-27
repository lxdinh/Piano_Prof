import { LED_THEMES, hexToRgb, inkOn } from '../theme/ledThemes';

const lum = (hex: string) => {
  const [r, g, b] = hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('inkOn', () => {
  it('picks the more readable of black and white on every light colour', () => {
    LED_THEMES.flatMap((t) => t.colors).forEach((c) => {
      const best = Math.max(contrast(c, '#ffffff'), contrast(c, '#2D2A26'));
      expect(contrast(c, inkOn(c))).toBeCloseTo(best, 5);
    });
  });
});
