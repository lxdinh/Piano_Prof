// Piano Professor — the moment right after paying.
// An immediate, concrete win (gems) and a week of real lessons to play, so the
// purchase turns into practice.
import React, { useEffect, useRef } from 'react';
import { View, Text } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import GlyphIcon from '../ui/GlyphIcon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import { FullBleed } from '../ui/Screen';
import { PREMIUM_WELCOME_GEMS, PREMIUM_PLAN, applyPremiumWelcome, hasPremiumWelcome } from '../data/premium';

const BROWN = '#4A3200';

export default function PremiumWelcome() {
  const { colors } = useAppTheme();
  const { activeProfile, updateActive } = useApp();
  const { go, reward } = useRouter();
  const { isTablet } = useStage();
  const granted = useRef(false);

  // Grant the welcome bonus exactly once (also guarded inside applyPremiumWelcome).
  useEffect(() => {
    if (granted.current || !activeProfile) return;
    granted.current = true;
    if (!hasPremiumWelcome(activeProfile)) {
      updateActive(applyPremiumWelcome(activeProfile));
      reward('gems', PREMIUM_WELCOME_GEMS);
    }
  }, [activeProfile, updateActive, reward]);

  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: isTablet ? 60 : 30, paddingHorizontal: isTablet ? 70 : 24 }}>
      <FullBleed gradient={['#FFCB2E', '#F5A623']} />
      <View style={{ flex: 1, gap: isTablet ? 18 : 9, alignItems: 'flex-start' }}>
        <Maestro mood="trophy" size={isTablet ? 200 : 112} bg="#ffffff66" ring={5} ringColor="#ffffff99" float />
        <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 44 : 29, lineHeight: isTablet ? 52 : 35, color: BROWN }}>
          Welcome to Premium
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <GlyphIcon name="gems" size={24} color={BROWN} />
          <Text style={{ flexShrink: 1, fontFamily: Fonts.family.heavy, fontSize: isTablet ? 19 : 15, color: BROWN }}>
            {PREMIUM_WELCOME_GEMS} gems, unlimited hearts and double XP are yours
          </Text>
        </View>
        <PPButton label="Start day 1" size="lg" variant="green" onPress={() => go('home')} style={{ marginTop: 4 }} />
      </View>

      {/* A plan you can start today beats a vague "enjoy". */}
      <View style={{ width: isTablet ? 500 : 370, backgroundColor: colors.surface, borderRadius: 24, paddingVertical: isTablet ? 24 : 14, paddingHorizontal: isTablet ? 28 : 20, gap: isTablet ? 14 : 7 }}>
        <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 24 : 18, color: colors.ink }}>Your first week</Text>
        {PREMIUM_PLAN.map((d) => (
          <View key={d.day} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: isTablet ? 36 : 28, height: isTablet ? 36 : 28, borderRadius: 18, backgroundColor: colors.selGold, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 17 : 14, color: colors.goldInk }}>{d.day}</Text>
            </View>
            <Text style={{ flex: 1, fontFamily: Fonts.family.bold, fontSize: isTablet ? 18 : 15, color: colors.ink }}>{d.title}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
