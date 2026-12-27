// Piano Professor — three things to know, then the placement test.
import React, { useState } from 'react';
import { View, Pressable, Text } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useHardwareBack, useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import Piano from '../ui/Piano';
import { StatChip } from '../ui/atoms';
import { Moment, ScreenHeader } from '../ui/Screen';

const SLIDES: { mood: string; title: string; body: string; kind?: 'piano' | 'stats' }[] = [
  { mood: 'teach', title: 'Meet Maestro', body: 'Your piano teacher. He talks you through every step, at your pace.' },
  { mood: 'conduct', title: 'Follow the lights', body: 'The glowing keys show what to play next. No sheet music needed.', kind: 'piano' },
  { mood: 'star', title: 'A little every day', body: 'Every lesson earns XP and gems, and every day you play grows your streak.', kind: 'stats' },
  { mood: 'idea', title: 'Use what you have', body: 'Play on the screen, or connect a light strip to your own piano. Maestro waits until you play the right key.' },
];

export default function Onboarding() {
  const { colors, isDark } = useAppTheme();
  const { go } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const [i, setI] = useState(0);
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;
  const prev = () => { if (!i) return false; setI(i - 1); return true; };
  useHardwareBack(prev);

  return (
    <Moment
      gradient={isDark ? ['#16273F', '#0A1424'] : ['#FFFDF6', '#FFF3D6']}
      header={i > 0 ? (
        <ScreenHeader onBack={prev} right={last ? undefined : (
          <Pressable onPress={() => go('placement')} accessibilityRole="button" hitSlop={10} style={{ paddingVertical: 10, paddingHorizontal: 16 }}>
            <Text style={{ fontFamily: Fonts.family.black, fontSize: 16, color: colors.inkSoft }}>{tr('common.skip')}</Text>
          </Pressable>
        )} />
      ) : <View style={{ height: 56 }} />}
      art={<Maestro mood={s.mood} size={isTablet ? 230 : 188} bg={colors.surface} ring={5} ringColor={colors.surface} float />}
      title={s.title} body={s.body}
      actions={(
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 22 }}>
          <PPButton label={last ? 'Find my level' : tr('home.continue')} size="lg" variant="green" onPress={() => (last ? go('placement') : setI(i + 1))} />
          <View style={{ flexDirection: 'row', gap: 8 }} accessible accessibilityLabel={`${i + 1} of ${SLIDES.length}`}>
            {SLIDES.map((x, k) => (
              <View key={x.title} style={{ width: k === i ? 24 : 9, height: 9, borderRadius: 999, backgroundColor: k === i ? colors.green : isDark ? '#ffffff40' : '#D9CBA0' }} />
            ))}
          </View>
        </View>
      )}
    >
      {s.kind === 'piano' && (
        <View style={{ width: '100%', maxWidth: 400, marginVertical: 4 }}>
          <Piano low={60} high={72} lit={{ 60: '#58CC02', 64: '#F5B800', 67: '#5BB8E3' }} height={isTablet ? 130 : 92} interactive={false} />
        </View>
      )}
      {s.kind === 'stats' && (
        <View style={{ flexDirection: 'row', gap: 10, marginVertical: 6 }}>
          <StatChip kind="streak" value={7} big />
          <StatChip kind="xp" value={250} big />
          <StatChip kind="gems" value={40} big />
        </View>
      )}
    </Moment>
  );
}
