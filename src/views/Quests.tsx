// Piano Professor — Daily quests. Three goals a day, collect gems when done,
// plus the free daily chest (variable reward) that brings learners back.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Animated } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import { questsToday, QuestKind, QuestState } from '../data/quests';
import { canOpenChest } from '../data/chest';
import * as haptics from '../feedback/haptics';
import GlyphIcon, { GlyphName } from '../ui/GlyphIcon';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import Screen from '../ui/Screen';
import { ProgressBar } from '../ui/atoms';
import { useReducedMotion } from '../ui/useReducedMotion';

const QUEST_GLYPH: Record<QuestKind, GlyphName> = { xp: 'xp', lessons: 'chord', perfect: 'perfect' };

function QuestRow({ q, onClaim }: { q: QuestState; onClaim: () => void }) {
  const { colors } = useAppTheme();
  const { isTablet } = useStage();
  const count = `${Math.min(q.current, q.quest.goal)}/${q.quest.goal}`;
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: isTablet ? 20 : 13, paddingHorizontal: 16, borderRadius: 20,
      backgroundColor: colors.surface, borderWidth: 2, borderColor: q.claimable ? colors.gold : colors.line, borderBottomWidth: 5,
    }}>
      <View style={{ width: 48, height: 48, borderRadius: 15, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <GlyphIcon name={QUEST_GLYPH[q.quest.kind]} size={27} />
      </View>
      <View style={{ flex: 1, gap: 6 }} accessible accessibilityLabel={`${q.quest.title}, ${count}${q.claimed ? ', collected' : ''}`}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 19 : 16, color: colors.ink }}>{q.quest.title}</Text>
          <Text style={{ fontFamily: Fonts.family.heavy, fontSize: 14, color: colors.inkSoft }}>{count}</Text>
        </View>
        <ProgressBar value={(q.current / q.quest.goal) * 100} height={12} color={q.done ? colors.green : colors.gold} />
      </View>
      <View style={{ minWidth: 86, alignItems: 'center' }}>
        {q.claimed ? <Icon name="check" size={26} color={colors.greenInk} />
          : q.claimable ? (
            <PPButton label={`+${q.quest.reward}`} size="sm" variant="gold" icon={<GlyphIcon name="gems" size={17} color="#5a3d00" />} onPress={() => { haptics.success(); onClaim(); }} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <GlyphIcon name="gems" size={18} />
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 16, color: colors.inkSoft }}>{q.quest.reward}</Text>
            </View>
          )}
      </View>
    </View>
  );
}

/**
 * The free daily chest. Its reward is variable (see data/chest.ts) — the
 * anticipation of an unknown payout is what pulls people back tomorrow.
 */
function ChestCard({ available, won, onOpen }: { available: boolean; won: number | null; onOpen: () => void }) {
  const { colors } = useAppTheme();
  const still = useReducedMotion();
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!available || still) return;
    const to = (toValue: number) => Animated.timing(shake, { toValue, duration: 90, useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([Animated.delay(1600), to(1), to(-1), to(0)]));
    loop.start();
    return () => { loop.stop(); shake.setValue(0); };
  }, [available, still, shake]);

  return (
    <Pressable
      onPress={onOpen} disabled={!available} accessibilityRole="button" accessibilityState={{ disabled: !available }}
      accessibilityLabel={available ? 'Open the daily chest' : 'Daily chest, opened today'}
      style={{
        width: '100%', alignItems: 'center', gap: 4, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 22,
        backgroundColor: available ? colors.selGold : colors.surface, borderWidth: 2,
        borderColor: available ? colors.gold : colors.line, borderBottomWidth: 6,
      }}
    >
      <Animated.View style={{ transform: [{ rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-12deg', '12deg'] }) }] }}>
        <Icon name={won != null ? 'gem' : 'gift'} size={54} color={available ? colors.goldInk : won != null ? '#4FC3F7' : colors.inkFaint} />
      </Animated.View>
      <Text style={{ fontFamily: Fonts.family.black, fontSize: 18, color: colors.ink, textAlign: 'center' }}>
        {won != null ? `You got ${won} gems` : available ? 'Open today’s chest' : 'Chest opened'}
      </Text>
      <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13.5, color: colors.inkSoft, textAlign: 'center' }}>
        {available ? 'Free gems, once a day' : 'There’s a new one tomorrow'}
      </Text>
    </Pressable>
  );
}

export default function Quests() {
  const { colors } = useAppTheme();
  const { activeProfile, claimQuest, openChest } = useApp();
  const { reward } = useRouter();
  const { isTablet } = useStage();
  const [won, setWon] = useState<number | null>(null);

  const quests = activeProfile ? questsToday(activeProfile) : [];
  const allDone = quests.length > 0 && quests.every((q) => q.done);
  const chestReady = activeProfile ? canOpenChest(activeProfile) : false;

  const open = () => {
    const gems = openChest();
    if (gems > 0) { setWon(gems); reward('gems', gems); }
  };

  return (
    <Screen title="Daily quests" sub={allDone ? 'All done. New ones tomorrow!' : 'New ones every day at midnight'} contentStyle={{ paddingTop: 8, justifyContent: isTablet ? 'center' : 'flex-start' }}>
      <View style={{ flexDirection: 'row', gap: isTablet ? 40 : 20, alignItems: 'flex-start', width: '100%', maxWidth: 1040, alignSelf: 'center' }}>
        <View style={{ width: isTablet ? 300 : 216, alignItems: 'center', gap: 14 }}>
          <Maestro mood={allDone ? 'trophy' : 'conduct'} size={isTablet ? 180 : 104} bg={colors.surface2} float />
          <ChestCard available={chestReady} won={won} onOpen={open} />
        </View>
        <View style={{ flex: 1, gap: 12 }}>
          {quests.map((q) => (
            <QuestRow key={q.quest.id} q={q} onClaim={() => { claimQuest(q.quest.id); reward('gems', q.quest.reward); }} />
          ))}
        </View>
      </View>
    </Screen>
  );
}
