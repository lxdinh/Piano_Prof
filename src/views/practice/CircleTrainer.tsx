// Piano Professor — Circle of fifths trainer.
// SVG wheel: outer ring = major keys, inner ring = their relative minors. Tap a
// wedge to hear the key; its two neighbours are the chords that go with it.
import React, { useState } from 'react';
import { View, Text, ScrollView, LayoutChangeEvent } from 'react-native';
import Svg, { Path, Text as SvgText, Circle } from 'react-native-svg';

import * as pianoEngine from '../../audio/pianoEngine';
import {
  COF_KEYS, cofSigText, majTriad, minTriad, majScaleMidi, minScaleMidi,
} from '../../data/theory';
import { useAppTheme } from '../../theme/AppTheme';
import { useStage } from '../../theme/responsive';
import { Fonts } from '../../theme/tokens';
import Icon from '../../ui/Icon';
import PPButton from '../../ui/PPButton';

const pol = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};

function annular(cx: number, cy: number, ri: number, ro: number, a0: number, a1: number): string {
  const [x0, y0] = pol(cx, cy, ro, a0); const [x1, y1] = pol(cx, cy, ro, a1);
  const [x2, y2] = pol(cx, cy, ri, a1); const [x3, y3] = pol(cx, cy, ri, a0);
  return `M${x0} ${y0} A${ro} ${ro} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${ri} ${ri} 0 0 0 ${x3} ${y3} Z`;
}

type Ring = 'maj' | 'min';

export default function CircleTrainer() {
  const { colors } = useAppTheme();
  const { isTablet } = useStage();
  const [sel, setSel] = useState(0);
  const [ring, setRing] = useState<Ring>('maj');
  const [box, setBox] = useState({ w: 0, h: 0 });
  // The wheel takes the height there is; shrinking the whole panel to fit
  // instead left 8-point text on a phone.
  const size = Math.min(box.h, box.w * 0.5, 560);
  const c = size / 2;
  const RO = size * 0.49; const R1 = size * 0.315; const RI = size * 0.165;

  const k = COF_KEYS[sel];
  const major = ring === 'maj';
  const name = (i: number, r: Ring = ring) => (r === 'maj' ? COF_KEYS[i].maj : COF_KEYS[i].min);
  const triad = (i: number, r: Ring = ring) => (r === 'maj' ? majTriad(COF_KEYS[i].root) : minTriad(COF_KEYS[i].minRoot));
  const hear = (i: number, r: Ring = ring) => { pianoEngine.playChord(triad(i, r), 60).catch(() => {}); };
  const pick = (i: number, r: Ring) => { setSel(i); setRing(r); hear(i, r); };
  // One step back and one step on: IV and V, the chords most songs need.
  const friends = [sel, (sel + 11) % 12, (sel + 1) % 12];
  const scale = major ? k.scale : [...k.scale.slice(5), ...k.scale.slice(0, 5)];

  const fill = (i: number, r: Ring) => {
    if (r === ring && i === sel) return { f: major ? '#58CC02' : '#8B5CF6', c: major ? '#1F3300' : '#ffffff' };
    if (r === ring && friends.includes(i)) return { f: colors.selGold, c: colors.ink };
    return r === 'maj' ? { f: colors.surface, c: colors.ink } : { f: colors.surface2, c: colors.inkSoft };
  };

  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: isTablet ? 50 : 22 }}
      onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size > 0 && (
        <>
          <Svg width={size} height={size}>
            {COF_KEYS.map((key, i) => (['maj', 'min'] as Ring[]).map((r) => {
              const f = fill(i, r);
              const [inner, outer] = r === 'maj' ? [R1, RO] : [RI, R1];
              const [x, y] = pol(c, c, (inner + outer) / 2, i * 30);
              const fs = size * (r === 'maj' ? 0.062 : 0.045);
              return (
                <React.Fragment key={key[r]}>
                  <Path d={annular(c, c, inner, outer, i * 30 - 15, i * 30 + 15)} fill={f.f} stroke={colors.line} strokeWidth={2} onPress={() => pick(i, r)} />
                  <SvgText x={x} y={y + fs * 0.35} fontSize={fs} fontFamily={Fonts.family.black} fill={f.c} textAnchor="middle" onPress={() => pick(i, r)}>{key[r]}</SvgText>
                </React.Fragment>
              );
            }))}
            <Circle cx={c} cy={c} r={RI} fill={colors.surface} stroke={colors.line} strokeWidth={2} />
            <SvgText x={c} y={c + size * 0.03} fontSize={size * 0.085} fontFamily={Fonts.family.black} fill={colors.ink} textAnchor="middle">{name(sel)}</SvgText>
          </Svg>

          <ScrollView style={{ flexGrow: 0, flexShrink: 1, width: isTablet ? 440 : 360 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: isTablet ? 16 : 8 }}>
            <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 38 : 25, lineHeight: isTablet ? 46 : 31, color: colors.ink }}>
              {major ? `${k.maj} major` : `${k.min.replace('m', '')} minor`}
            </Text>
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: isTablet ? 18 : 14.5, lineHeight: isTablet ? 26 : 20, color: colors.inkSoft }}>
              {cofSigText(k)}. Shares its notes with {major ? `${k.min.replace('m', '')} minor` : `${k.maj} major`}.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {scale.map((n, i) => (
                <View key={n} style={{ minWidth: isTablet ? 48 : 38, alignItems: 'center', paddingVertical: 5, paddingHorizontal: 8, borderRadius: 11, backgroundColor: i === 0 ? fill(sel, ring).f : colors.surface, borderWidth: 2, borderColor: i === 0 ? 'transparent' : colors.line }}>
                  <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 18 : 15, color: i === 0 ? fill(sel, ring).c : colors.ink }}>{n}</Text>
                </View>
              ))}
            </View>
            <PPButton
              label="Play the scale" size="sm" variant="white" icon={<Icon name="play" size={14} color="#2E84AD" />} style={{ alignSelf: 'flex-start' }}
              onPress={() => { pianoEngine.playSequence(major ? majScaleMidi(k.root) : minScaleMidi(k.minRoot), 180).catch(() => {}); }}
            />
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: isTablet ? 18 : 14.5, lineHeight: isTablet ? 26 : 20, color: colors.inkSoft }}>
              These three chords carry hundreds of songs:
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {friends.map((i, n) => (
                <PPButton key={name(i)} label={name(i)} size="sm" variant={n === 0 ? 'green' : 'gold'} onPress={() => hear(i)} />
              ))}
            </View>
          </ScrollView>
        </>
      )}
    </View>
  );
}
