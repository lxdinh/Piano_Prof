// Piano Professor — Home / "Learn" hub: continue hero + poster-card shelves.
import React from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { Fonts } from '../theme/tokens';
import Shell from '../nav/Shell';
import Maestro from '../ui/Maestro';
import Icon, { IconName } from '../ui/Icon';
import GlyphIcon from '../ui/GlyphIcon';
import PPButton from '../ui/PPButton';
import { ProgressBar } from '../ui/atoms';
import { ItemKind, ItemState, ShelfItem, levelById } from '../data/content';
import { useT } from '../i18n/useT';
import { useStage } from '../theme/responsive';
import {
  deriveShelves, DerivedItem, DerivedShelf, activeItem, activeShelf, shelfProgressPct, DAILY_GOAL_XP,
} from '../data/progress';
import { questsToday, claimableCount } from '../data/quests';
import { leaderboard } from '../data/leaderboard';

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

const KIND_ICON: Record<ItemKind, IconName> = {
  lesson: 'piano', song: 'music', concept: 'book', exercise: 'bolt',
};

/** Cards that fit side by side; the last is always cut off, hinting at more. */
const POSTER = { phone: 150, tablet: 156 };

/** Open a lesson, or explain why not. One rule for the hero and the cards. */
function useOpenItem() {
  const { go, toast } = useRouter();
  const { premium } = useApp();
  return (item: ShelfItem, state: ItemState) => {
    if (state === 'soon') return toast('This lesson is still being written');
    if (item.premium && !premium) return go('paywall');
    if (state === 'locked') return toast('Finish the lesson before this one first');
    go('lesson', { item });
  };
}

function PosterCard({ item, shelf }: { item: DerivedItem; shelf: DerivedShelf }) {
  const { colors } = useAppTheme();
  const { isTablet } = useStage();
  const { premium } = useApp();
  const open = useOpenItem();
  const tr = useT();
  const state = item.derivedState;
  const waiting = state === 'locked' || state === 'soon';
  const title = tr.item(item.id, item.title);
  const stars = item.derivedStars ?? 0;
  const status = state === 'done' ? `done, ${stars} of 3 stars`
    : state === 'active' ? 'next up' : state === 'soon' ? 'coming soon' : 'locked';

  return (
    <Pressable
      onPress={() => open(item, state)}
      accessibilityRole="button" accessibilityLabel={`${title}, ${status}`}
      style={{
        width: isTablet ? POSTER.tablet : POSTER.phone, borderRadius: 16, backgroundColor: colors.surface,
        borderWidth: 2, borderColor: state === 'active' ? shelf.color : colors.line, borderBottomWidth: 5, overflow: 'hidden',
      }}
    >
      {/* Only the picture fades. Fading the whole card took its title below
          readable contrast. */}
      <LinearGradient colors={[shelf.color, shelf.deep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ height: isTablet ? 82 : 70, alignItems: 'center', justifyContent: 'center', opacity: waiting ? 0.45 : 1 }}>
        <Icon name={KIND_ICON[item.kind]} size={isTablet ? 34 : 30} color="#ffffff" />
        {item.premium && !premium && state !== 'soon' && (
          <View style={{ position: 'absolute', top: 6, right: 6, backgroundColor: '#00000055', borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 }}>
            <Text style={{ color: '#fff', fontFamily: Fonts.family.black, fontSize: 11 }}>PRO</Text>
          </View>
        )}
      </LinearGradient>
      <View style={{ paddingHorizontal: 11, paddingTop: 9, paddingBottom: 8, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 15 : 14.5, color: waiting ? colors.inkSoft : colors.ink }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.family.bold, fontSize: 12, color: colors.inkFaint }}>{item.kind === 'song' ? item.sub : tr.sub(item.id, item.sub)}</Text>
        <View style={{ height: 24, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {state === 'done' && [0, 1, 2].map((i) => (
            <Icon key={i} name={i < stars ? 'star' : 'starline'} size={16} color={i < stars ? colors.gold : colors.line} />
          ))}
          {state === 'active' && (
            <>
              <Icon name="play" size={14} color={colors.greenInk} />
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 13, color: colors.greenInk }}>{tr('common.start')}</Text>
            </>
          )}
          {state === 'locked' && <Icon name="lock" size={16} color={colors.inkFaint} />}
          {state === 'soon' && (
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: 12, color: colors.inkFaint }}>Coming soon</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

/** A row that leads somewhere: quests, the family league. */
function LinkRow({ icon, iconBg, title, sub, onPress, highlight, right }: {
  icon: React.ReactNode; iconBg: string; title: string; sub: string; onPress: () => void;
  highlight?: boolean; right?: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`}
      style={{
        flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14,
        borderRadius: 20, backgroundColor: colors.surface,
        borderWidth: 2, borderColor: highlight ? colors.gold : colors.line, borderBottomWidth: 5,
      }}
    >
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.family.black, fontSize: 16, color: colors.ink }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>{sub}</Text>
      </View>
      {right ?? <Icon name="chevronRight" size={22} color={colors.inkFaint} />}
    </Pressable>
  );
}

function Skeleton() {
  const { colors } = useAppTheme();
  const block = (w: any, h: number, extra?: object) => (
    <View style={{ width: w, height: h, borderRadius: 14, backgroundColor: colors.surface2, ...extra }} />
  );
  return (
    <Shell active="home">
      {block('100%', 150, { borderRadius: 24 })}
      {[0, 1].map((r) => (
        <View key={r} style={{ marginTop: 26, gap: 12 }}>
          {block(180, 18)}
          <View style={{ flexDirection: 'row', gap: 14 }}>
            {[0, 1, 2, 3].map((i) => <React.Fragment key={i}>{block(150, 150, { borderRadius: 16 })}</React.Fragment>)}
          </View>
        </View>
      ))}
    </Shell>
  );
}

export default function Home() {
  const { colors } = useAppTheme();
  const { activeProfile, profiles, ready } = useApp();
  const { go } = useRouter();
  const { isTablet } = useStage();
  const open = useOpenItem();
  const tr = useT();

  if (!ready) return <Skeleton />;

  const progress = activeProfile?.progress ?? {};
  const shelves = deriveShelves(progress);
  const next = activeItem(progress);
  const heroShelf = activeShelf(progress);
  const pct = shelfProgressPct(progress);
  const todayXp = activeProfile?.todayXp ?? 0;
  const goalXp = activeProfile?.dailyGoalXp ?? DAILY_GOAL_XP;
  const left = goalXp - todayXp;

  const quests = activeProfile ? questsToday(activeProfile) : [];
  const claimable = activeProfile ? claimableCount(activeProfile) : 0;
  // The league only means something once there is someone to race.
  const ranks = profiles.length >= 2 ? leaderboard(profiles) : [];
  const mine = ranks.find((r) => r.profile.id === activeProfile?.id);

  return (
    <Shell active="home">
      {/* What to do next: the one big thing on this screen. The deep end of the
          gradient is under the words; white on bright green is hard to read. */}
      <LinearGradient colors={[heroShelf.deep, heroShelf.color]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.6 }}
        style={{ borderRadius: 22, padding: isTablet ? 22 : 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={{ flex: 1, gap: 7 }}>
          <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 16 : 14, color: '#fff' }}>
            {next ? tr('home.continueLearning') : 'You finished every lesson so far'}
          </Text>
          <Text numberOfLines={2} accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 32 : 26, lineHeight: isTablet ? 38 : 31, color: '#fff' }}>
            {next ? tr.item(next.id, next.title) : 'All caught up!'}
          </Text>
          <View style={{ maxWidth: isTablet ? 340 : 280 }} accessible accessibilityLabel={`${tr(`level.${heroShelf.levelId}`)}: ${pct}% done`}>
            <ProgressBar value={pct} height={isTablet ? 12 : 11} color="#fff" track="#ffffff55" />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 7 }}>
            <PPButton
              label={next ? tr('home.continue') : tr('nav.practice')} size="md" variant="white" textColor={heroShelf.deep}
              onPress={() => (next ? open(next, 'active') : go('practice'))}
            />
            {/* One line, not two: how far along today is, or, once it is close,
                how little is left. Effort rises as a goal comes within reach. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name={left <= 0 ? 'check' : 'bolt'} size={18} color="#fff" />
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 15, color: '#fff' }}>
                {left <= 0 ? 'Daily goal reached' : left <= 20 ? `${left} XP to today's goal` : `${todayXp} of ${goalXp} XP today`}
              </Text>
            </View>
          </View>
        </View>
        <Maestro mood={next ? 'cheer' : 'trophy'} size={isTablet ? 132 : 104} bg="#ffffff33" ring={3} ringColor="#ffffff55" float />
      </LinearGradient>

      {activeProfile && (
        <View style={{ flexDirection: 'row', gap: 14, marginTop: 14 }}>
          <LinkRow
            icon={<Icon name="target" size={24} color={colors.goldInk} />} iconBg={colors.selGold}
            title="Daily quests" sub={`${quests.filter((q) => q.done).length} of ${quests.length} done`}
            onPress={() => go('quests')} highlight={claimable > 0}
            right={claimable > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.gold, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 13 }}>
                <Icon name="gem" size={15} color="#5a3d00" />
                <Text style={{ fontFamily: Fonts.family.black, fontSize: 14, color: '#5a3d00' }}>Collect</Text>
              </View>
            ) : undefined}
          />
          {mine && (
            <LinkRow
              icon={<GlyphIcon name="league" size={24} color={colors.skyInk} />} iconBg={colors.selSky}
              title="Family league" sub={`${ordinal(mine.place)} of ${ranks.length}, ${mine.xp} XP this week`}
              onPress={() => go('leaderboard')}
            />
          )}
        </View>
      )}

      {shelves.map((shelf) => (
        <View key={shelf.levelId} style={{ marginTop: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
            <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 18, color: colors.ink }}>{tr(`level.${shelf.levelId}`)}</Text>
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkFaint }}>{tr('grade')} {levelById(shelf.levelId).grade}</Text>
          </View>
          {/* Runs out to the screen's edge, so cards slide off it instead of
              stopping at an invisible wall. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 20 }}>
            {shelf.items.map((item) => <PosterCard key={item.id} item={item} shelf={shelf} />)}
          </ScrollView>
        </View>
      ))}
    </Shell>
  );
}
