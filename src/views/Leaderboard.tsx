// Piano Professor — Family League: rank the household by XP earned this week.
import React from 'react';
import { View, Text } from 'react-native';
import { useAppTheme } from '../theme/AppTheme';
import { useApp, MAX_PROFILES } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { Fonts } from '../theme/tokens';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import GlyphIcon from '../ui/GlyphIcon';
import Screen from '../ui/Screen';
import { useStage } from '../theme/responsive';
import { liveStreak } from '../data/progress';
import { leaderboard, Rank } from '../data/leaderboard';

/** Gold, silver, bronze. */
const MEDAL = ['#F5C32C', '#CBD3DA', '#E2A56B'];

function RankRow({ rank, isMe }: { rank: Rank; isMe: boolean }) {
  const { colors } = useAppTheme();
  const { seatHolders } = useApp();
  const p = rank.profile;
  const streak = liveStreak(p, seatHolders.includes(p.id));
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 18,
      backgroundColor: isMe ? colors.selSky : colors.surface,
      borderWidth: 2, borderColor: isMe ? colors.sky : colors.line, borderBottomWidth: 5,
    }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: MEDAL[rank.place - 1] ?? 'transparent' }}>
        <Text style={{ fontFamily: Fonts.family.black, fontSize: 18, lineHeight: 22, color: MEDAL[rank.place - 1] ? '#3A2C00' : colors.inkSoft }}>{rank.place}</Text>
      </View>
      <Maestro mood={p.avatar} size={48} bg={p.bg} fit="head" />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: Fonts.family.black, fontSize: 17, color: colors.ink }}>
          {p.name}{isMe ? ' (you)' : ''}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <GlyphIcon name="streak" size={14} />
          <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>{streak === 1 ? '1 day' : `${streak} days`}, {p.xp} XP in total</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Icon name="bolt" size={16} color={colors.gold} />
        <Text style={{ fontFamily: Fonts.family.black, fontSize: 18, color: colors.ink }}>{rank.xp}</Text>
      </View>
    </View>
  );
}

export default function Leaderboard() {
  const { colors } = useAppTheme();
  const { profiles, activeId } = useApp();
  const { go } = useRouter();
  const { isTablet } = useStage();
  const ranks = leaderboard(profiles);

  return (
    <Screen title="Family league" sub="XP earned in the last 7 days" contentStyle={{ paddingTop: 8, justifyContent: isTablet ? 'center' : 'flex-start' }}>
      <View style={{ flexDirection: 'row', gap: 26, justifyContent: 'center', alignItems: 'flex-start' }}>
        <Maestro mood="trophy" size={isTablet ? 200 : 136} bg={colors.selGold} float />
        <View style={{ flex: 1, maxWidth: 620, gap: 10 }}>
          {ranks.map((r) => <RankRow key={r.profile.id} rank={r} isMe={r.profile.id === activeId} />)}
          {profiles.length < 2 && (
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: 15, color: colors.inkSoft }}>
              A league needs at least two players. Add someone from your family and see who practises most.
            </Text>
          )}
          {profiles.length < MAX_PROFILES && (
            <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
              <PPButton
                label="Add a player" size="sm" variant={profiles.length < 2 ? 'green' : 'white'}
                icon={<Icon name="plus" size={16} color={profiles.length < 2 ? '#fff' : '#2E84AD'} />}
                onPress={() => go('createProfile')}
              />
            </View>
          )}
        </View>
      </View>
    </Screen>
  );
}
