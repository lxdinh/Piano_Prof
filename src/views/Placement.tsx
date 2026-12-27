// Piano Professor — placement test (5 questions → score → level).
import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';

import { useAppTheme } from '../theme/AppTheme';
import { useHardwareBack, useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import Icon, { IconName } from '../ui/Icon';
import ScrollFit from '../ui/ScrollFit';
import { IconButton } from '../ui/Screen';
import { ProgressBar } from '../ui/atoms';
import { PLACEMENT } from '../data/content';
import * as haptics from '../feedback/haptics';

/** One picture per question, in PLACEMENT order. */
const QUESTION_ICON: IconName[] = ['piano', 'book', 'music', 'swap', 'star'];

export default function Placement() {
  const { colors } = useAppTheme();
  const { go, back } = useRouter();
  const { isTablet } = useStage();
  // Which option was picked per question, so going back can undo one.
  const [picks, setPicks] = useState<number[]>([]);
  const i = Math.min(picks.length, PLACEMENT.length - 1);
  const q = PLACEMENT[i];

  const undo = () => {
    if (!picks.length) return false;
    setPicks(picks.slice(0, -1));
    return true;
  };
  useHardwareBack(undo);

  const choose = (k: number) => {
    haptics.tap();
    const next = [...picks.slice(0, i), k];
    if (next.length < PLACEMENT.length) { setPicks(next); return; }
    const score = PLACEMENT.reduce((sum, ques, n) => sum + (ques.noScore ? 0 : ques.a[next[n]].v), 0);
    go('placementResult', { score });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingLeft: 8, paddingRight: 28 }}>
        <IconButton icon="chevronLeft" label="Back" onPress={() => { if (!undo()) back(); }} />
        <View style={{ flex: 1 }} accessible accessibilityLabel={`Question ${i + 1} of ${PLACEMENT.length}`}>
          <ProgressBar value={((i + 1) / PLACEMENT.length) * 100} height={12} />
        </View>
      </View>
      <ScrollFit pad={isTablet ? 30 : 14}>
        <View style={{ width: '100%', maxWidth: 680, gap: isTablet ? 34 : 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: colors.selSky, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={QUESTION_ICON[i]} size={30} color={colors.skyInk} />
            </View>
            <Text accessibilityRole="header" style={{ flexShrink: 1, fontFamily: Fonts.family.black, fontSize: isTablet ? 34 : 26, lineHeight: isTablet ? 40 : 31, color: colors.ink }}>{q.q}</Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {q.a.map((opt, k) => (
              <Pressable
                key={opt.t} onPress={() => choose(k)} accessibilityRole="button"
                style={{
                  flexGrow: 1, flexBasis: '45%', paddingVertical: isTablet ? 24 : 18, paddingHorizontal: 18, borderRadius: 18,
                  borderWidth: 2, borderColor: colors.line, borderBottomWidth: 5, backgroundColor: colors.surface,
                }}
              >
                <Text style={{ fontFamily: Fonts.family.heavy, fontSize: isTablet ? 20 : 17, color: colors.ink, textAlign: 'center' }}>{opt.t}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollFit>
    </View>
  );
}
