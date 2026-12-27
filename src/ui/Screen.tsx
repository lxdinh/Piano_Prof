// Piano Professor — the frame every full screen shares.
//
// About fifteen screens each drew their own back arrow and title, all slightly
// different sizes and none labelled for screen readers. And the "moment"
// screens (lesson complete, upsell, welcome…) stacked a big penguin, headline,
// text and button in one tall column. That is right on a tablet and wrong on a
// phone held sideways, which is only 394 units tall: the button — the one thing
// the screen exists for — ended up below the edge.
import React from 'react';
import { View, Text, Pressable, ScrollView, ViewStyle, StyleProp } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useAppTheme } from '../theme/AppTheme';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import Icon, { IconName } from './Icon';

/** Wider than any side gutter or camera cutout <Stage> pads, in canvas units. */
const BLEED = 160;

/**
 * Paints a screen's background right to the physical edges. <Stage> keeps a
 * small side gutter so buttons never touch the glass; on a coloured screen that
 * gutter showed through as a cream stripe down each side.
 */
export function FullBleed({ color, gradient }: { color?: string; gradient?: readonly [string, string, ...string[]] }) {
  const box: ViewStyle = { position: 'absolute', top: 0, bottom: 0, left: -BLEED, right: -BLEED };
  if (gradient) return <LinearGradient pointerEvents="none" colors={gradient} style={box} />;
  return <View pointerEvents="none" style={[box, { backgroundColor: color }]} />;
}

/** A round icon button that is always big enough to hit and always labelled. */
export function IconButton({ icon, label, onPress, color, bg, size = 26, style }: {
  icon: IconName; label: string; onPress: () => void;
  color?: string; bg?: string; size?: number; style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={[{
        width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
        backgroundColor: bg ?? 'transparent',
      }, style]}
    >
      <Icon name={icon} size={size} color={color ?? colors.ink} />
    </Pressable>
  );
}

export function ScreenHeader({ title, sub, close, onBack, right, color }: {
  title?: string; sub?: string;
  /** Show an X (leave) instead of an arrow (go back a step). */
  close?: boolean;
  onBack?: () => void; right?: React.ReactNode;
  /** Ink for coloured backgrounds; follows the theme otherwise. */
  color?: string;
}) {
  const { colors } = useAppTheme();
  const { back } = useRouter();
  const { isTablet } = useStage();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 56, paddingHorizontal: 8, paddingVertical: 6 }}>
      <IconButton icon={close ? 'close' : 'chevronLeft'} label={close ? 'Close' : 'Back'} onPress={onBack ?? back} color={color} />
      <View style={{ flex: 1, minWidth: 0 }}>
        {title ? (
          <Text
            accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}
            style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 26 : 22, color: color ?? colors.ink, includeFontPadding: false }}
          >
            {title}
          </Text>
        ) : null}
        {sub ? (
          <Text numberOfLines={1} style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: color ?? colors.inkSoft }}>{sub}</Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

/** A plain screen: header on top, scrolling body underneath. */
export default function Screen({ children, scroll = true, contentStyle, ...header }: {
  children: React.ReactNode; scroll?: boolean; contentStyle?: StyleProp<ViewStyle>;
} & React.ComponentProps<typeof ScreenHeader>) {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader {...header} />
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={[{ flexGrow: 1, paddingHorizontal: 22, paddingBottom: 26 }, contentStyle]}
        >
          {children}
        </ScrollView>
      ) : <View style={[{ flex: 1 }, contentStyle]}>{children}</View>}
    </View>
  );
}

/**
 * One moment, one decision: the penguin, a headline, and what to do next.
 *
 * Phones put the penguin beside the words so the buttons are always on screen;
 * tablets have the height to stack them. Text scrolls if a translation runs
 * long, but `actions` never do.
 */
export function Moment({ art, title, body, children, actions, header, bg, gradient, color, width }: {
  art: React.ReactNode;
  title: string; body?: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  header?: React.ReactNode;
  bg?: string; gradient?: readonly [string, string, ...string[]];
  /** Text colour on a coloured background. */
  color?: string;
  /** How wide the words may run. */
  width?: number;
}) {
  const { colors } = useAppTheme();
  const { isTablet } = useStage();
  const ink = color ?? colors.ink;
  const align = isTablet ? 'center' as const : 'flex-start' as const;
  const maxW = width ?? (isTablet ? 640 : 470);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {(bg || gradient) && <FullBleed color={bg} gradient={gradient} />}
      {header}
      <View style={{
        flex: 1, flexDirection: isTablet ? 'column' : 'row', alignItems: 'center', justifyContent: 'center',
        gap: isTablet ? 22 : 34, paddingHorizontal: 24,
        paddingTop: header ? 0 : 16, paddingBottom: 16,
      }}>
        {art}
        <View style={{ flexShrink: 1, maxHeight: '100%', width: '100%', maxWidth: maxW, gap: isTablet ? 18 : 12, alignItems: align }}>
          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1, width: '100%' }} showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: isTablet ? 12 : 8, alignItems: align }}
          >
            <Text accessibilityRole="header" style={{
              fontFamily: Fonts.family.black, fontSize: isTablet ? 40 : 28, lineHeight: isTablet ? 46 : 33,
              color: ink, textAlign: isTablet ? 'center' : 'left',
            }}>
              {title}
            </Text>
            {body ? (
              <Text style={{
                fontFamily: Fonts.family.heavy, fontSize: isTablet ? 18 : 15.5, lineHeight: isTablet ? 26 : 22,
                color: color ?? colors.inkSoft, textAlign: isTablet ? 'center' : 'left',
              }}>
                {body}
              </Text>
            ) : null}
            {children}
          </ScrollView>
          {actions ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: isTablet ? 'center' : 'flex-start' }}>
              {actions}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
