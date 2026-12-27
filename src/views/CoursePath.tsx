// Piano Professor — choose learning path (Chords vs Soloist) → Home.
import React from 'react';
import { View, Text, Pressable } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import Icon, { IconName } from '../ui/Icon';
import Screen from '../ui/Screen';
import { LearningPath, levelById } from '../data/content';

function PathCard({ icon, title, body, onPress, color, ink }: {
  icon: IconName; title: string; body: string; onPress: () => void; color: string; ink: string;
}) {
  const { colors } = useAppTheme();
  const { isTablet } = useStage();
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${body}`}
      style={{ flex: 1, maxWidth: 380, backgroundColor: colors.surface, borderRadius: 24, borderWidth: 2, borderColor: colors.line, borderBottomWidth: 6, padding: isTablet ? 32 : 20, gap: 10 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 60, height: 60, borderRadius: 18, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={32} color="#fff" />
        </View>
        <Text style={{ flex: 1, fontFamily: Fonts.family.black, fontSize: isTablet ? 30 : 25, color: colors.ink }}>{title}</Text>
        <Icon name="chevronRight" size={26} color={ink} />
      </View>
      <Text style={{ fontFamily: Fonts.family.bold, fontSize: isTablet ? 18 : 15.5, lineHeight: isTablet ? 26 : 22, color: colors.inkSoft }}>{body}</Text>
    </Pressable>
  );
}

export default function CoursePath() {
  const { colors } = useAppTheme();
  const { updateActive } = useApp();
  const { params, go } = useRouter();
  const tr = useT();
  const level = levelById(params.levelId ?? 'el');

  const pick = (path: LearningPath) => {
    updateActive({ placed: true, path, levelId: level.id, grade: level.grade });
    go('home');
  };

  return (
    <Screen title={tr('path.title')} sub={tr('path.switch')} contentStyle={{ justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 18, width: '100%', justifyContent: 'center', paddingBottom: 30 }}>
        <PathCard icon="piano" title="Chords" color={colors.green} ink={colors.greenInk}
          body="Play the songs you love with chord shapes, fast." onPress={() => pick('chords')} />
        <PathCard icon="music" title="Soloist" color={colors.sky} ink={colors.skyInk}
          body="Read notes and play melodies the traditional way." onPress={() => pick('soloist')} />
      </View>
    </Screen>
  );
}
