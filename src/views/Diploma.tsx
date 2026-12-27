// Piano Professor — the certificate: a paper card to be proud of, and to share.
// It keeps its warm paper look in dark mode too; it is an object, not a screen.
import React from 'react';
import { View, Text, Share } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import { levelById } from '../data/content';
import { songsLearned } from '../data/progress';
import GlyphIcon, { GlyphName } from '../ui/GlyphIcon';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import Screen, { Moment, ScreenHeader } from '../ui/Screen';

const PAPER = '#FFFDF4';
const INK = '#3A3226';
const GOLD = '#C9A227';
const GOLD_INK = '#7A5C00';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function Diploma() {
  const { colors } = useAppTheme();
  const { activeProfile: p, streak } = useApp();
  const { go } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const level = levelById(p?.levelId ?? 'kg');
  const lessons = Object.keys(p?.progress ?? {}).length;

  // It used to certify a whole completed grade to anyone who opened it.
  if (!p || lessons === 0) {
    return (
      <Moment
        header={<ScreenHeader close />} title="Your certificate is waiting"
        art={<Maestro mood="conduct" size={isTablet ? 220 : 170} bg={colors.selGold} float />}
        body="Finish your first lesson and it’s yours, with your name on it."
        actions={<PPButton label={tr('common.startLearning')} size="lg" variant="green" onPress={() => go('home')} />}
      />
    );
  }

  const share = () => {
    Share.share({
      message: `${p.name} has finished ${plural(lessons, 'piano lesson')} with Piano Professor, and earned ${p.xp} XP!`,
    }).catch(() => {});
  };
  const stats: [GlyphName, string][] = [
    ['streak', plural(streak, 'day')], ['xp', `${p.xp} XP`], ['songs', plural(songsLearned(p), 'song')],
  ];
  const k = isTablet ? 1.5 : 1;

  return (
    <Screen close contentStyle={{ paddingTop: 0, justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 26, marginTop: isTablet ? 0 : -40 }}>
        <View style={{ width: 540 * k, flexShrink: 1, backgroundColor: PAPER, borderRadius: 16, borderWidth: 4, borderColor: GOLD, padding: 5 }}>
          <View style={{ borderWidth: 1.5, borderColor: GOLD, borderRadius: 9, paddingVertical: 12 * k, paddingHorizontal: 20, alignItems: 'center' }}>
            <View style={{ width: 72 * k, height: 72 * k, borderRadius: 60, backgroundColor: GOLD, alignItems: 'center', justifyContent: 'center' }}>
              <Maestro mood="trophy" size={62 * k} bg="transparent" />
            </View>
            <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 25 * k, lineHeight: 34 * k, color: INK }}>Certificate of achievement</Text>
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13.5 * k, color: GOLD_INK }}>{tr('dip.awardedTo')}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: Fonts.family.black, fontSize: 40 * k, lineHeight: 50 * k, color: GOLD_INK }}>{p.name}</Text>
            <View style={{ height: 2, alignSelf: 'stretch', marginHorizontal: 50 * k, backgroundColor: GOLD, opacity: 0.45, marginBottom: 7 * k }} />
            <Text style={{ fontFamily: Fonts.family.heavy, fontSize: 15 * k, lineHeight: 21 * k, color: INK, textAlign: 'center' }}>
              for finishing {plural(lessons, 'lesson')} in {tr(`level.${level.id}`)}, grade {level.grade}
            </Text>
            <View style={{ flexDirection: 'row', gap: 22 * k, marginTop: 9 * k }}>
              {stats.map(([g, v]) => (
                <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <GlyphIcon name={g} size={18 * k} />
                  <Text style={{ fontFamily: Fonts.family.black, fontSize: 14 * k, color: INK }}>{v}</Text>
                </View>
              ))}
            </View>
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13 * k, color: GOLD_INK, marginTop: 9 * k }}>
              Signed by Maestro, {new Date().getFullYear()}
            </Text>
          </View>
        </View>
        <View style={{ gap: 12 }}>
          <PPButton label="Share" size="md" variant="gold" icon={<Icon name="share" size={18} color="#5a3d00" />} onPress={share} />
          <PPButton label="Keep learning" size="md" variant="green" onPress={() => go('home')} />
        </View>
      </View>
    </Screen>
  );
}
