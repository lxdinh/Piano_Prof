// Piano Professor — placement result (assigned level reveal).
import React from 'react';
import { View, Text } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import { levelFromScore } from '../data/content';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import { Moment, ScreenHeader } from '../ui/Screen';

export default function PlacementResult() {
  const { colors, isDark } = useAppTheme();
  const { params, go } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const level = levelFromScore(params.score ?? 0);
  const art = isTablet ? 230 : 190;

  return (
    <Moment
      header={<ScreenHeader />}
      gradient={isDark ? ['#16273F', '#0A1320'] : ['#FFFDF6', '#FFF3D6']}
      art={(
        <View>
          <Maestro mood="trophy" size={art} bg={colors.surface} ring={6} ringColor={level.color} float />
          <View style={{ position: 'absolute', bottom: -6, right: -6, width: 68, height: 68, borderRadius: 20, backgroundColor: level.color, borderWidth: 4, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: Fonts.family.black, fontSize: 25, lineHeight: 30, color: '#fff' }}>{level.short}</Text>
          </View>
        </View>
      )}
      title={`${tr('placement.placed')} ${tr(`level.${level.id}`)}`}
      body={`${tr('grade')} ${level.grade}. ${level.blurb}`}
      actions={<PPButton label={tr('home.continue')} size="lg" variant="green" onPress={() => go('coursePath', { levelId: level.id })} />}
    />
  );
}
