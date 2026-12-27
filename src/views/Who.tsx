// Piano Professor — "Who's playing?" family profile picker.
import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp, MAX_PROFILES } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import { Profile } from '../data/content';
import { liveStreak } from '../data/progress';
import GlyphIcon from '../ui/GlyphIcon';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PopupCard from '../ui/PopupCard';
import PPButton from '../ui/PPButton';
import { FullBleed, IconButton } from '../ui/Screen';

export default function Who() {
  const { colors, isDark } = useAppTheme();
  const { profiles, seatHolders, setActive, removeProfile } = useApp();
  const { go } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const [manage, setManage] = useState(false);
  const [removing, setRemoving] = useState<Profile | null>(null);
  // Four across on a phone; five or more scroll sideways.
  const size = isTablet ? 148 : 108;

  const pick = (p: Profile) => {
    setActive(p.id);
    go(manage ? 'editProfile' : p.placed ? 'home' : 'onboarding');
  };

  const name = { fontFamily: Fonts.family.black, fontSize: isTablet ? 24 : 19, maxWidth: size + 20, textAlign: 'center' } as const;
  return (
    <View style={{ flex: 1 }}>
      <FullBleed gradient={isDark ? ['#0E2136', '#0A1424'] : ['#EAF9DA', '#FFFAEC']} />
      <View style={{ height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 14 }}>
        {profiles.length > 0 && (
          <Pressable
            onPress={() => setManage((m) => !m)} accessibilityRole="button" hitSlop={6}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 16, borderRadius: 999, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.surface }}
          >
            <Icon name={manage ? 'check' : 'pencil'} size={16} color={colors.inkSoft} />
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: 14, color: colors.inkSoft }}>{manage ? tr('who.done') : tr('who.manage')}</Text>
          </Pressable>
        )}
      </View>

      <View style={{ flex: 1, justifyContent: 'center', paddingBottom: 44 }}>
        <Text accessibilityRole="header" style={{ textAlign: 'center', fontFamily: Fonts.family.black, fontSize: isTablet ? 42 : 30, lineHeight: isTablet ? 50 : 36, color: colors.ink }}>
          {tr('who.title')}
        </Text>
        <Text style={{ textAlign: 'center', fontFamily: Fonts.family.bold, fontSize: isTablet ? 18 : 14.5, color: colors.inkSoft }}>
          {manage ? 'Tap a player to edit' : tr('who.subtitle')}
        </Text>
        <ScrollView
          horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: isTablet ? 30 : 12 }}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'flex-start', gap: isTablet ? 34 : 24, paddingHorizontal: 30, paddingVertical: 10 }}
        >
          {profiles.map((p) => {
            const streak = liveStreak(p, seatHolders.includes(p.id));
            return (
              <View key={p.id}>
                <Pressable
                  onPress={() => pick(p)} accessibilityRole="button"
                  accessibilityLabel={manage ? `Edit ${p.name}` : `${p.name}, ${streak} day streak`}
                  style={{ alignItems: 'center', gap: 10 }}
                >
                  <View>
                    <Maestro mood={p.avatar} size={size} bg={p.bg} ring={isTablet ? 5 : 4} ringColor={p.color} fit="head" />
                    <View style={{
                      position: 'absolute', bottom: -4, right: -4, flexDirection: 'row', alignItems: 'center', gap: 3,
                      backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 9,
                      borderWidth: 2, borderColor: colors.line,
                    }}>
                      {manage ? <Icon name="pencil" size={16} color={colors.inkSoft} /> : (
                        <>
                          <GlyphIcon name="streak" size={15} />
                          <Text style={{ fontFamily: Fonts.family.black, fontSize: 14, color: colors.streakInk }}>{streak}</Text>
                        </>
                      )}
                    </View>
                  </View>
                  <Text numberOfLines={1} style={[name, { color: colors.ink }]}>{p.name}</Text>
                </Pressable>
                {manage && profiles.length > 1 && (
                  <IconButton
                    icon="trash" label={`Remove ${p.name}`} onPress={() => setRemoving(p)} size={18} color="#fff" bg={colors.errorDeep}
                    style={{ position: 'absolute', top: -8, right: -8, width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: colors.surface }}
                  />
                )}
              </View>
            );
          })}

          {profiles.length < MAX_PROFILES && !manage && (
            <Pressable onPress={() => go('createProfile')} accessibilityRole="button" accessibilityLabel={tr('create.create')} style={{ alignItems: 'center', gap: 10 }}>
              <View style={{
                width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: colors.inkFaint,
                borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface,
              }}>
                <Icon name="plus" size={size * 0.36} color={colors.inkSoft} />
              </View>
              <Text numberOfLines={1} style={[name, { color: colors.inkSoft }]}>{tr('who.add')}</Text>
            </Pressable>
          )}
        </ScrollView>
      </View>

      {removing && (
        <PopupCard width={440} onDismiss={() => setRemoving(null)}>
          <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 24, color: colors.ink, textAlign: 'center' }}>Remove {removing.name}?</Text>
          <Text style={{ fontFamily: Fonts.family.bold, fontSize: 15, color: colors.inkSoft, textAlign: 'center' }}>
            Their lessons, streak and gems are deleted for good.
          </Text>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 10 }}>
            <PPButton label="Keep" size="md" variant="white" onPress={() => setRemoving(null)} />
            <PPButton label="Remove" size="md" variant="danger" onPress={() => { removeProfile(removing.id); setRemoving(null); }} />
          </View>
        </PopupCard>
      )}
    </View>
  );
}
