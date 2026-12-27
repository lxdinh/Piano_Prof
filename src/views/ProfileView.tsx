// Piano Professor — Profile tab: identity, stat tiles, weekly XP, achievements.
import React from 'react';
import { View, Text } from 'react-native';
import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { Fonts } from '../theme/tokens';
import Shell from '../nav/Shell';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import { Card } from '../ui/atoms';
import { levelById, Profile } from '../data/content';
import { weeklyXp, deriveAchievements, songsLearned } from '../data/progress';
import { useT } from '../i18n/useT';
import GlyphIcon, { GlyphName } from '../ui/GlyphIcon';

function StatTile({ glyph, value, label }: { glyph: GlyphName; value: string; label: string }) {
  const { colors } = useAppTheme();
  return (
    <Card pad={14} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      {/* vector, not emoji — stays crisp under the canvas scale */}
      <GlyphIcon name={glyph} size={26} />
      <Text style={{ fontFamily: Fonts.family.black, fontSize: 22, color: colors.ink }}>{value}</Text>
      <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>{label}</Text>
    </Card>
  );
}

export default function ProfileView() {
  const { colors } = useAppTheme();
  const { activeProfile, streak } = useApp();
  const { go } = useRouter();
  const tr = useT();
  const p: Profile | null = activeProfile;
  const level = levelById(p?.levelId ?? 'el');
  const week = p ? weeklyXp(p) : [];
  const goal = p?.dailyGoalXp ?? 50;
  const maxXp = Math.max(1, ...week.map((w) => w.xp));
  const achievements = p ? deriveAchievements(p) : [];

  return (
    <Shell active="profile">
      {/* identity */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
        <Maestro mood={p?.avatar ?? 'cool'} size={110} bg={p?.bg ?? colors.surface2} ring={5} ringColor={level.color} fit="head" />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontFamily: Fonts.family.black, fontSize: 30, color: colors.ink }}>{p?.name ?? 'Player'}</Text>
          <Text style={{ fontFamily: Fonts.family.bold, fontSize: 15, color: colors.inkSoft }}>
            {tr(`level.${level.id}`)}, grade {level.grade}. {p?.path === 'soloist' ? 'Soloist' : 'Chords'} path.
          </Text>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <PPButton label={tr('profile.edit')} size="sm" variant="white" onPress={() => go('editProfile')} />
            <PPButton label={tr('profile.switch')} size="sm" variant="ghost" onPress={() => go('who')} />
            <PPButton label="League" size="sm" variant="sky" icon={<GlyphIcon name="league" size={16} color="#fff" />} onPress={() => go('leaderboard')} />
            <PPButton label="Certificate" size="sm" variant="gold" icon={<GlyphIcon name="diploma" size={16} color="#5a3d00" />} onPress={() => go('diploma')} />
          </View>
        </View>
      </View>

      {/* stat tiles */}
      <View style={{ flexDirection: 'row', gap: 12, marginTop: 22 }}>
        <StatTile glyph="streak" value={`${streak}`} label={tr('pf.dayStreak')} />
        <StatTile glyph="xp" value={`${p?.xp ?? 0}`} label={tr('pf.totalXp')} />
        <StatTile glyph="gems" value={`${p?.gems ?? 0}`} label={tr('pf.gems')} />
        <StatTile glyph="songs" value={`${p ? songsLearned(p) : 0}`} label={tr('pf.songsLearned')} />
      </View>

      {/* weekly XP */}
      <Text style={{ fontFamily: Fonts.family.black, fontSize: 18, color: colors.ink, marginTop: 26, marginBottom: 12 }}>{tr('profile.thisWeek')}</Text>
      <Card>
        {/* Green days reached the daily goal, gold days came close. */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 124 }}>
          {week.map((w, i) => (
            <View key={i} accessible accessibilityLabel={`${w.label}, ${w.xp} XP`} style={{ alignItems: 'center', gap: 4, flex: 1 }}>
              {w.xp > 0 && <Text style={{ fontFamily: Fonts.family.heavy, fontSize: 12.5, color: colors.inkSoft }}>{w.xp}</Text>}
              <View style={{ width: 22, height: Math.max(6, (w.xp / maxXp) * 78), borderRadius: 8, backgroundColor: w.xp >= goal ? colors.green : w.xp > 0 ? colors.gold : colors.line }} />
              <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>{w.label}</Text>
            </View>
          ))}
        </View>
      </Card>

      {/* achievements */}
      <Text style={{ fontFamily: Fonts.family.black, fontSize: 18, color: colors.ink, marginTop: 26, marginBottom: 12 }}>{tr('profile.achievements')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {achievements.map((a) => (
          <Card key={a.id} pad={14} style={{ flexGrow: 1, flexBasis: 200, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <GlyphIcon name={a.glyph} size={32} color={a.done ? undefined : colors.inkFaint} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 15.5, color: a.done ? colors.ink : colors.inkSoft }}>{a.name}</Text>
              <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: a.done ? colors.greenInk : colors.inkSoft }}>
                {a.done ? 'Earned' : 'Not yet'}
              </Text>
            </View>
          </Card>
        ))}
      </View>
    </Shell>
  );
}
