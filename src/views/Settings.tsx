// Piano Professor — Settings: language, goal, sound, appearance, hardware, account.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, Switch } from 'react-native';
import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { Fonts } from '../theme/tokens';
import Icon, { IconName } from '../ui/Icon';
import LangDropdown from '../ui/LangDropdown';
import { Card } from '../ui/atoms';
import Screen from '../ui/Screen';
import { ledThemeById } from '../theme/ledThemes';
import {
  isReminderOn, setReminder, getReminderHour, formatHour, REMINDER_HOURS,
} from '../notifications/reminders';
import Constants from 'expo-constants';
import { useAccount } from '../account/AccountProvider';
import { getOmrServer } from '../omr/omrConfig';
import { DEV_TAPS_NEEDED, isDevOptionsEnabled, revealTaps, setDevOptionsEnabled } from '../services/devOptions';
import { useT } from '../i18n/useT';

const GOALS = [
  { key: 'goal.casual', xp: 20 }, { key: 'goal.regular', xp: 50 },
  { key: 'goal.serious', xp: 100 }, { key: 'goal.intense', xp: 150 },
];

/** Shown on the About row; app.json's value, with a fallback for tests. */
const APP_VERSION = Constants.expoConfig?.version ?? '0.6.0';
/** Taps on the version row further apart than this start a fresh count. */
const TAP_WINDOW_MS = 2000;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 16, color: colors.ink, marginLeft: 4 }}>{title}</Text>
      <Card pad={0} style={{ borderRadius: 20, borderBottomWidth: 5, paddingHorizontal: 14, paddingVertical: 4 }}>{children}</Card>
    </View>
  );
}

function LinkRow({ icon, label, value, onPress }: { icon: IconName; label: string; value?: string; onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 }}>
      <Icon name={icon} size={22} color={colors.skyInk} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: Fonts.family.bold, fontSize: 16, color: colors.ink }}>{label}</Text>
      {value ? <Text numberOfLines={1} style={{ maxWidth: '45%', fontFamily: Fonts.family.bold, fontSize: 14, color: colors.inkFaint }}>{value}</Text> : null}
      <Icon name="chevronRight" size={20} color={colors.inkFaint} />
    </Pressable>
  );
}

function ToggleRow({ icon, label, value, onChange }: { icon: IconName; label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50 }}>
      <Icon name={icon} size={22} color={colors.skyInk} />
      <Text style={{ flex: 1, fontFamily: Fonts.family.bold, fontSize: 16, color: colors.ink }}>{label}</Text>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: colors.green, false: colors.line }} thumbColor="#fff" />
    </View>
  );
}

export default function Settings() {
  const { colors, isDark, toggle } = useAppTheme();
  const {
    activeProfile, updateActive, muted, setMuted, ambient: backgroundMusic, setAmbient, voice, setVoice, led,
  } = useApp();
  const { go, toast } = useRouter();
  const tr = useT();
  const { account } = useAccount();
  const accountLabel = account && !account.isAnonymous ? (account.email ?? 'Signed in') : 'Not signed in';
  const goalXp = activeProfile?.dailyGoalXp ?? 50;
  const [reminders, setReminders] = useState(false);
  const [reminderHour, setReminderHour] = useState(18);
  const [omrServer, setOmrServerState] = useState<string | null>(null);
  useEffect(() => { getOmrServer().then(setOmrServerState).catch(() => {}); }, []);
  useEffect(() => {
    isReminderOn().then(setReminders);
    getReminderHour().then(setReminderHour);
  }, []);

  // Developer options hide behind the usual gesture: seven taps on the
  // version row. Learners never need the scan-server override — the shipped
  // build has the address baked into OMR_CONFIG.serverUrl.
  const [devOptions, setDevOptions] = useState(false);
  useEffect(() => { isDevOptionsEnabled().then(setDevOptions).catch(() => {}); }, []);
  const taps = useRef({ count: 0, at: 0 });
  const onVersionTap = useCallback(async () => {
    const now = Date.now();
    const t = taps.current;
    t.count = now - t.at > TAP_WINDOW_MS ? 1 : t.count + 1;
    t.at = now;
    if (!revealTaps(t.count, DEV_TAPS_NEEDED)) return;
    t.count = 0;
    const next = !devOptions;
    setDevOptions(next);
    await setDevOptionsEnabled(next);
    toast(next ? tr('set.devEnabled') : tr('set.devDisabled'));
  }, [devOptions, toast, tr]);

  // Empty is a valid, working state — importing falls back to the bundled
  // demo score — so this says "Demo", not "Not set".
  const scanServerRow = (
    <LinkRow
      icon="camera" label={tr('set.scanServer')}
      value={omrServer ? 'Configured' : 'Demo'}
      onPress={() => go('omrServer')}
    />
  );

  const pickHour = async (h: number) => { setReminderHour(h); await setReminder(true, h); };
  const switchReminders = async (on: boolean) => {
    setReminders(on);
    const ok = await setReminder(on, reminderHour);
    setReminders(ok);
    // Refused by the phone: say so, or the switch just seems broken.
    if (on && !ok) toast("Allow notifications in your phone's settings to get reminders");
  };

  return (
    <Screen title={tr('settings.title')}>
      <View style={{ flexDirection: 'row', gap: 20, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 18 }}>
          <Section title={tr('settings.lessonSound')}>
            {/* Applied by <SoundSettings>, here and at every launch. */}
            <ToggleRow icon="sound" label="Piano sounds" value={!muted} onChange={(v) => setMuted(!v)} />
            <ToggleRow icon="mic" label={tr('settings.voice')} value={voice} onChange={setVoice} />
            <ToggleRow icon="headphones" label={tr('settings.bgMusic')} value={backgroundMusic} onChange={setAmbient} />
          </Section>

          <Section title={tr('settings.dailyGoal')}>
            <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 10 }}>
              {GOALS.map((g) => {
                const on = g.xp === goalXp;
                return (
                  <Pressable key={g.xp} onPress={() => updateActive({ dailyGoalXp: g.xp })}
                    accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${tr(g.key)}, ${g.xp} XP a day`}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 14, backgroundColor: on ? colors.selGreen : colors.surface2, borderWidth: 2, borderColor: on ? colors.green : 'transparent' }}>
                    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontFamily: Fonts.family.black, fontSize: 14, color: colors.ink }}>{tr(g.key)}</Text>
                    <Text style={{ fontFamily: Fonts.family.bold, fontSize: 12, color: colors.inkSoft }}>{g.xp} XP</Text>
                  </Pressable>
                );
              })}
            </View>
            <ToggleRow icon="bell" label={reminders ? `${tr('settings.reminders')}, ${formatHour(reminderHour)}` : tr('settings.reminders')} value={reminders} onChange={(v) => { void switchReminders(v); }} />
            {/* Choosing the practice time is the point: a specific committed
                time ("I practise at 5 PM") follows through far better than a
                vague intention to practise. */}
            {reminders && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 }}>
                {REMINDER_HOURS.map((h) => {
                  const on = h === reminderHour;
                  return (
                    <Pressable
                      key={h} onPress={() => { void pickHour(h); }} hitSlop={4}
                      accessibilityRole="radio" accessibilityState={{ checked: on }}
                      style={{
                        paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 2,
                        backgroundColor: on ? colors.selGreen : colors.surface2, borderColor: on ? colors.green : colors.line,
                      }}
                    >
                      <Text style={{ fontFamily: Fonts.family.black, fontSize: 13, color: on ? colors.greenInk : colors.inkSoft }}>{formatHour(h)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Section>

          <Section title={tr('settings.language')}>
            <View style={{ paddingVertical: 10 }}>
              <LangDropdown value={activeProfile?.lang ?? 'en'} onChange={(lang) => updateActive({ lang })} />
            </View>
          </Section>
        </View>

        <View style={{ flex: 1, gap: 18 }}>
          <Section title={tr('settings.hardware')}>
            <LinkRow icon="bluetooth" label={tr('set.ledStrip')} value={led.connected ? tr('set.connected') : tr('set.notConnected')} onPress={() => go('pair')} />
            <LinkRow icon="sparkle" label={tr('set.ledThemesShort')} value={ledThemeById(led.theme).name} onPress={() => go('ledSettings')} />
            <LinkRow icon="target" label={tr('set.recalibrate')} onPress={() => go('calibration')} />
            {/* Dev builds keep the scan-server row where it always was; once
                developer options are on it lives in its own section below. */}
            {__DEV__ && !devOptions && scanServerRow}
          </Section>

          <Section title={tr('settings.account')}>
            <LinkRow icon="user" label={tr('settings.account')} value={accountLabel} onPress={() => go('account')} />
            <LinkRow icon="crown" label={tr('settings.subscription')} onPress={() => go('manageSub')} />
            <LinkRow icon="swap" label={tr('settings.switchProfile')} onPress={() => go('who')} />
          </Section>

          <Section title={tr('settings.appearance')}>
            <ToggleRow icon="moon" label={tr('settings.darkMode')} value={isDark} onChange={() => toggle()} />
          </Section>

          {devOptions && (
            <Section title={tr('set.developer')}>
              {scanServerRow}
            </Section>
          )}
        </View>
      </View>

      {/* About. Deliberately quiet: it is a version label first, and the
          seven-tap developer toggle second. */}
      <Pressable onPress={onVersionTap} hitSlop={8} style={{ alignSelf: 'center', marginTop: 22, paddingVertical: 8, paddingHorizontal: 16 }}>
        <Text style={{ fontFamily: Fonts.family.bold, fontSize: 12, color: colors.inkFaint }}>
          {`Piano Professor v${APP_VERSION}`}
        </Text>
      </Pressable>
    </Screen>
  );
}
