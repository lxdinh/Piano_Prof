// Piano Professor — light themes for the LED strip.
//
// A theme colours the CELEBRATIONS (the light show at the end of a lesson) and
// free play. It deliberately does not recolour lessons: there, right hand is
// always warm and left hand always cool, and the learner reads those colours.
export interface LedTheme { id: string; name: string; colors: string[]; }

export const LED_THEMES: LedTheme[] = [
  { id: 'rainbow', name: 'Rainbow', colors: ['#FF4B4B', '#FF9600', '#F5B800', '#58CC02', '#5BB8E3', '#8B5CF6'] },
  { id: 'grass', name: 'Grass', colors: ['#58CC02', '#A6E34D', '#2F8F00'] },
  { id: 'ocean', name: 'Ocean', colors: ['#5BB8E3', '#2456C8', '#7FF0E4'] },
  { id: 'sunset', name: 'Sunset', colors: ['#FF7A52', '#F5B800', '#FF4B7A'] },
  { id: 'mono', name: 'Candlelight', colors: ['#FFE9C2', '#FFD08A', '#FFF6E5'] },
];

export const ledThemeById = (id: string): LedTheme =>
  LED_THEMES.find((t) => t.id === id) ?? LED_THEMES[0];

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The theme's colour for one key: neighbours step through the palette. */
export const ledThemeColor = (theme: LedTheme, midi: number): string =>
  theme.colors[((midi % theme.colors.length) + theme.colors.length) % theme.colors.length];

/** Black or white, whichever reads better on this colour. */
export function inkOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.228 ? '#2D2A26' : '#ffffff';
}
