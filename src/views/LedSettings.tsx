// Piano Professor — light settings: colour theme + brightness, shown live.
import React, { useEffect, useMemo } from 'react';
import { View, Text, Pressable } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { LED_THEMES, ledThemeById, ledThemeColor } from '../theme/ledThemes';
import { useApp } from '../state/AppState';
import { useHardware } from '../state/HardwareProvider';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import Piano from '../ui/Piano';
import PPButton from '../ui/PPButton';
import Screen from '../ui/Screen';

const BRIGHTNESS = [25, 50, 75, 100];
const LOW = 60;
const HIGH = 84;

export default function LedSettings() {
  const { colors } = useAppTheme();
  const { led, setLed } = useApp();
  const { hw } = useHardware();
  const { go } = useRouter();
  const { isTablet } = useStage();
  const theme = ledThemeById(led.theme);

  const lit = useMemo(() => {
    const next: Record<number, string> = {};
    for (let m = LOW; m <= HIGH; m++) next[m] = ledThemeColor(theme, m);
    return next;
  }, [theme]);

  // With a strip connected, every choice plays on the real thing.
  useEffect(() => {
    if (!led.connected) return;
    hw.ledEffect('celebration', []);
    return () => hw.ledClear();
  }, [hw, led.connected, led.theme, led.brightness]);

  const label = { fontFamily: Fonts.family.black, fontSize: 16, color: colors.ink } as const;
  return (
    <Screen title="Light settings" contentStyle={{ gap: isTablet ? 26 : 14 }}>
      <Piano low={LOW} high={HIGH} lit={lit} height={isTablet ? 200 : 104} interactive={false} hideNoteNames />

      <View style={{ flexDirection: isTablet ? 'column' : 'row', gap: isTablet ? 26 : 24 }}>
        <View style={{ flex: isTablet ? undefined : 3, gap: 8 }}>
          <Text style={label}>Colours</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {LED_THEMES.map((t) => {
              const on = theme.id === t.id;
              return (
                <Pressable key={t.id} onPress={() => setLed({ theme: t.id })}
                  accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t.name}
                  style={{ alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 13, minWidth: 84, borderRadius: 16, backgroundColor: on ? colors.selSky : colors.surface, borderWidth: 2, borderColor: on ? colors.sky : colors.line, borderBottomWidth: 4 }}>
                  <View style={{ flexDirection: 'row' }}>
                    {t.colors.slice(0, 3).map((c, i) => (
                      <View key={c} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c, marginLeft: i ? -5 : 0, borderWidth: 1.5, borderColor: colors.surface }} />
                    ))}
                  </View>
                  <Text style={{ fontFamily: Fonts.family.black, fontSize: 13, color: colors.ink }}>{t.name}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>
            For free play and celebrations. In lessons the colours show which hand to use, so they stay the same.
          </Text>
        </View>

        <View style={{ flex: isTablet ? undefined : 2, gap: 8 }}>
          <Text style={label}>Brightness</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {BRIGHTNESS.map((b) => {
              const on = led.brightness === b;
              return (
                <Pressable key={b} onPress={() => setLed({ brightness: b })}
                  accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${b} percent`}
                  style={{ minWidth: 58, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14, backgroundColor: on ? colors.selGold : colors.surface, borderWidth: 2, borderColor: on ? colors.gold : colors.line, borderBottomWidth: 4 }}>
                  <Text style={{ fontFamily: Fonts.family.black, fontSize: 15, color: on ? colors.goldInk : colors.inkSoft }}>{b}%</Text>
                </Pressable>
              );
            })}
          </View>
          {!led.connected && (
            <View style={{ gap: 8, alignItems: 'flex-start' }}>
              <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>
                Connect your light strip to see this on your piano.
              </Text>
              <PPButton label="Connect" size="sm" variant="sky" onPress={() => go('pair')} />
            </View>
          )}
        </View>
      </View>
    </Screen>
  );
}
