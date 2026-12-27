// Piano Professor — Streak: the count, the next milestone, the calendar.
import React from 'react';
import { View, Text } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import {
  MILESTONES, nextMilestone, milestoneProgress, earnedMilestones, monthCalendar,
} from '../data/streak';
import GlyphIcon from '../ui/GlyphIcon';
import Icon, { IconName } from '../ui/Icon';
import PPButton from '../ui/PPButton';
import Screen from '../ui/Screen';
import { Card, ProgressBar } from '../ui/atoms';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** One drawn badge per milestone, in MILESTONES order. */
const BADGE: { icon: IconName; color: string }[] = [
  { icon: 'sparkle', color: '#58CC02' }, { icon: 'flame', color: '#FF6A2B' }, { icon: 'bolt', color: '#F5B800' },
  { icon: 'star', color: '#F5B800' }, { icon: 'gem', color: '#4FC3F7' }, { icon: 'crown', color: '#F5B800' }, { icon: 'music', color: '#A855F7' },
];

export default function Streak() {
  const { colors } = useAppTheme();
  const { activeProfile: p, streak } = useApp();
  const { go } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const freezes = p?.streakFreezes ?? 0;
  const next = nextMilestone(streak);
  const toGo = next ? next.days - streak : 0;
  const earned = new Set(earnedMilestones(streak).map((m) => m.days));
  const now = new Date();
  const cells = p ? monthCalendar(p) : [];
  const cell = isTablet ? 42 : 26;

  return (
    <Screen title="Your streak" contentStyle={{ justifyContent: isTablet ? 'center' : 'flex-start' }}>
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'flex-start', width: '100%', maxWidth: 1000, alignSelf: 'center' }}>
        <View style={{ flex: 1, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <GlyphIcon name="streak" size={isTablet ? 128 : 84} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 84 : 56, lineHeight: isTablet ? 88 : 60, color: colors.streakInk }}>{streak}</Text>
              <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 22 : 17, color: colors.ink }}>{tr('pf.dayStreak')}</Text>
            </View>
          </View>

          <Card pad={14} style={{ gap: 8 }}>
            {next ? (
              <>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ flexShrink: 1, fontFamily: Fonts.family.black, fontSize: 16, color: colors.ink }}>
                    {toGo === 1 ? 'One more day' : `${toGo} more days`} to {next.name}
                  </Text>
                  <Text style={{ fontFamily: Fonts.family.black, fontSize: 15, color: colors.streakInk }}>{streak}/{next.days}</Text>
                </View>
                <ProgressBar value={milestoneProgress(streak) * 100} height={12} color={colors.streak} />
              </>
            ) : (
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 16, color: colors.ink }}>Every milestone earned. Legendary!</Text>
            )}
          </Card>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name="shield" size={24} color={colors.skyInk} />
            <Text style={{ flex: 1, fontFamily: Fonts.family.bold, fontSize: 14.5, lineHeight: 20, color: colors.inkSoft }}>
              {freezes === 0 ? 'A streak freeze covers a day you miss.'
                : freezes === 1 ? 'One freeze ready. It covers a day you miss.'
                  : `${freezes} freezes ready. Each covers a day you miss.`}
            </Text>
            <PPButton label="Get a freeze" size="sm" variant="sky" onPress={() => go('shop')} />
          </View>
        </View>

        <Card pad={isTablet ? 20 : 12} style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 17, color: colors.ink, marginLeft: 6 }}>{MONTHS[now.getMonth()]}</Text>
          <View style={{ flexDirection: 'row' }}>
            {DOW.map((d, i) => (
              <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: Fonts.family.heavy, fontSize: 12.5, color: colors.inkSoft }}>{d}</Text>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {cells.map((c, i) => (
              <View key={i} style={{ width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 2 }}>
                {c && (
                  <View accessible accessibilityLabel={`${MONTHS[now.getMonth()]} ${c.day}${c.active ? ', practised' : ''}`} style={{
                    width: cell, height: cell, borderRadius: cell / 2, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: c.active ? colors.streakDark : 'transparent',
                    borderWidth: c.today ? 2.5 : 0, borderColor: c.active ? colors.gold : colors.streak,
                  }}>
                    <Text style={{ fontFamily: Fonts.family.heavy, fontSize: isTablet ? 16 : 13, color: c.active ? '#fff' : colors.inkSoft }}>{c.day}</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        </Card>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: isTablet ? 32 : 12, width: '100%', maxWidth: 1000, alignSelf: 'center' }}>
        {MILESTONES.map((m, i) => {
          const on = earned.has(m.days);
          const size = isTablet ? 76 : 44;
          return (
            <View key={m.days} accessible accessibilityLabel={`${m.name}, ${m.days} days, ${on ? 'earned' : 'not earned yet'}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2.5, borderColor: on ? BADGE[i].color : colors.line, backgroundColor: on ? colors.selGold : colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={BADGE[i].icon} size={size * 0.52} color={on ? BADGE[i].color : colors.inkFaint} />
              </View>
              <Text numberOfLines={1} style={{ fontFamily: Fonts.family.heavy, fontSize: isTablet ? 15 : 12.5, color: on ? colors.ink : colors.inkSoft }}>{m.name}</Text>
              <Text style={{ fontFamily: Fonts.family.bold, fontSize: isTablet ? 14 : 12, color: colors.inkSoft }}>{m.days} days</Text>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
