// Piano Professor — treble-clef staff renderer for a chord (SVG): five lines,
// whole-note heads, ledger lines and accidentals. Drawn on a 230×134 board and
// scaled to whatever size is asked for.
import React from 'react';
import Svg, { G, Line, Ellipse, Path, Circle, Text as SvgText } from 'react-native-svg';
import { useAppTheme } from '../theme/AppTheme';
import { Fonts } from '../theme/tokens';
import { BuiltChord, spellChord } from '../data/theory';

const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const W = 230;
const H = 134;
const GAP = 13;                  // distance between staff lines
const TOP = H / 2 - 2 * GAP;     // top staff line
const BOTTOM = TOP + 4 * GAP;    // bottom line (E4)
const NOTE_X = W * 0.64;

/**
 * The treble clef, drawn. As a character (𝄞) it depends on a music font most
 * Android phones don't ship, and showed up there as an empty box. The spiral
 * wraps the second line from the bottom: G.
 */
function TrebleClef({ color }: { color: string }) {
  const g = BOTTOM - GAP;
  return (
    <G transform={`translate(42 ${g})`}>
      <Path
        d="M1 8 C-7 8 -9 -3 -1 -7 C8 -11 17 -4 15 6 C13 16 0 20 -9 13 C-20 4 -17 -11 -6 -21 C3 -30 12 -39 10 -51 C9 -58 2 -58 -1 -50 C-5 -38 1 -14 5 12 C7 26 6 33 -1 33 C-6 33 -9 30 -9 26"
        stroke={color} strokeWidth={3.1} strokeLinecap="round" strokeLinejoin="round" fill="none"
      />
      <Circle cx={-6.4} cy={26.6} r={3.7} fill={color} />
    </G>
  );
}

export default function StaffChord({ chord, width = W, height = H }: {
  chord: BuiltChord; width?: number; height?: number;
}) {
  const { colors } = useAppTheme();
  const spelled = spellChord(chord);

  // steps above E4 (diatonic); E4 index = 4*7 + 2 = 30
  const stepOf = (letterIdx: number, midi: number) => {
    const oct = Math.round((midi - LETTER_PC[letterIdx]) / 12) - 1;
    return (oct * 7 + letterIdx) - 30;
  };
  const yOf = (steps: number) => BOTTOM - steps * (GAP / 2);

  // collect ledger line steps needed (even steps below 0 / above 8)
  const ledgers = new Set<number>();
  spelled.forEach((n) => {
    const s = stepOf(n.letterIdx, n.midi);
    for (let k = -2; k >= s; k -= 2) ledgers.add(k);
    for (let k = 10; k <= s; k += 2) ledgers.add(k);
  });

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${W} ${H}`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Line key={i} x1={14} x2={W - 14} y1={TOP + i * GAP} y2={TOP + i * GAP} stroke={colors.inkFaint} strokeWidth={1.6} />
      ))}
      <TrebleClef color={colors.ink} />
      {Array.from(ledgers).map((s) => (
        <Line key={s} x1={NOTE_X - 15} x2={NOTE_X + 15} y1={yOf(s)} y2={yOf(s)} stroke={colors.inkFaint} strokeWidth={1.6} />
      ))}
      {spelled.map((n, i) => {
        const s = stepOf(n.letterIdx, n.midi);
        const y = yOf(s);
        // stagger seconds (adjacent steps) so heads don't overlap
        const prev = i > 0 ? stepOf(spelled[i - 1].letterIdx, spelled[i - 1].midi) : null;
        const dx = prev !== null && Math.abs(s - prev) === 1 ? 14 : 0;
        // Accidentals on neighbouring thirds sit in two columns, as printed.
        const ax = NOTE_X - (i % 2 ? 40 : 18);
        return (
          <React.Fragment key={n.midi}>
            {n.acc !== '' && (
              <SvgText x={ax} y={y + 6} fontSize={18} fontFamily={Fonts.family.black} fill={colors.ink} textAnchor="end">{n.acc}</SvgText>
            )}
            <Ellipse cx={NOTE_X + dx} cy={y} rx={8.4} ry={5.8} stroke={colors.ink} strokeWidth={2.4} fill={colors.surface} transform={`rotate(-14 ${NOTE_X + dx} ${y})`} />
          </React.Fragment>
        );
      })}
    </Svg>
  );
}
