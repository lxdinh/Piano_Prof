// Piano Professor — create a profile, or edit the active one.
//
// Two routes share this form. `createProfile` adds a player only when the form
// is saved: it used to add one called "New" the moment "+" was tapped, so
// backing out left a stranger in the family. `editProfile` changes the active
// player and keeps everything the form doesn't show.
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import { AVATARS, NEW_PROFILE_GIFTS } from '../data/content';
import { todayKey } from '../services/dateKey';
import LangDropdown from '../ui/LangDropdown';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import { ScreenHeader } from '../ui/Screen';

/** Each new player gets the next colour, so a family can tell its rings apart. */
const RING_COLORS = ['#58CC02', '#FF7A52', '#9b6bff', '#5BB8E3', '#F5B800'];

export default function CreateProfile() {
  const { colors } = useAppTheme();
  const { activeProfile, profiles, addProfile, setActive, updateActive } = useApp();
  const { screen, go, back, replace } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();
  const editing = screen === 'editProfile' && activeProfile ? activeProfile : null;

  const [name, setName] = useState(editing?.name ?? '');
  const [lang, setLang] = useState(editing?.lang ?? activeProfile?.lang ?? 'en');
  const [avatar, setAvatar] = useState(
    () => AVATARS.find((a) => a.mood === editing?.avatar) ?? AVATARS[profiles.length % AVATARS.length]);
  const ring = editing?.color ?? RING_COLORS[profiles.length % RING_COLORS.length];
  const ok = name.trim().length > 0;

  const save = () => {
    const form = { name: name.trim(), avatar: avatar.mood, bg: avatar.bg, lang };
    if (editing) {
      updateActive(form);
      if (editing.placed) back(); else go('onboarding');
      return;
    }
    const id = addProfile({
      ...form, color: ring,
      // New learners start with something to protect. See NEW_PROFILE_GIFTS.
      ...NEW_PROFILE_GIFTS,
      xp: 0, levelId: 'kg', grade: 1, placed: false, path: 'chords', lastUnit: '',
      lastActiveDate: todayKey(), // makes day 1 of the streak genuine
    });
    setActive(id);
    // Replaced, so "back" can't return to this form and add the same person twice.
    replace('onboarding');
  };

  const label = { fontFamily: Fonts.family.black, fontSize: 15, color: colors.ink } as const;
  const pick = isTablet ? 76 : 58;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title={tr(editing ? 'create.edit' : 'create.title')}
        right={(
          <PPButton
            label={tr(editing ? 'common.save' : 'home.continue')} size="sm" variant="green"
            disabled={!ok} onPress={save} style={{ marginRight: 10 }}
          />
        )}
      />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ flexGrow: 1, flexDirection: 'row', gap: isTablet ? 60 : 30, paddingHorizontal: isTablet ? 60 : 28, paddingTop: 10, paddingBottom: 26 }}>
        <View style={{ width: isTablet ? 340 : 260, gap: 14 }}>
          <View style={{ alignItems: 'center', paddingVertical: 8 }}>
            <Maestro mood={avatar.mood} size={isTablet ? 180 : 112} bg={avatar.bg} ring={5} ringColor={ring} fit="head" />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={label}>{tr('create.firstName')}</Text>
            <TextInput
              value={name} onChangeText={setName} maxLength={16} accessibilityLabel={tr('create.firstName')}
              placeholder="Type a name" placeholderTextColor={colors.inkFaint}
              autoCapitalize="words" autoCorrect={false} returnKeyType="done"
              style={{ borderWidth: 2.5, borderColor: ok ? colors.green : colors.line, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 16, fontFamily: Fonts.family.bold, fontSize: 18, color: colors.ink, backgroundColor: colors.surface }}
            />
          </View>
          <View style={{ gap: 6 }}>
            <Text style={label}>{tr('settings.language')}</Text>
            <LangDropdown value={lang} onChange={setLang} />
          </View>
        </View>

        <View style={{ flex: 1, gap: 8 }}>
          <Text style={label}>{tr('create.pickMaestro')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: isTablet ? 14 : 9 }}>
            {AVATARS.map((a) => {
              const on = a.mood === avatar.mood;
              return (
                <Pressable
                  key={a.mood} onPress={() => setAvatar(a)}
                  accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${a.mood} Maestro`}
                  style={{ padding: 3, borderRadius: pick, borderWidth: 3, borderColor: on ? ring : 'transparent' }}
                >
                  <Maestro mood={a.mood} size={pick} bg={a.bg} fit="head" />
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
