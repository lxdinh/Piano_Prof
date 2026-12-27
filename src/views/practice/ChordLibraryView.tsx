// Piano Professor — Chord library (Practice tab).
//
// Pick a family, pick a chord, pick a note to build it on. Every pick plays,
// and the keys to press are always on screen: that is the whole lesson.
import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';

import * as pianoEngine from '../../audio/pianoEngine';
import {
  CHORD_FAMILIES, CHORD_ROOTS, ChordFamily, chordTypeById, buildChord, spellChord,
} from '../../data/theory';
import { useT } from '../../i18n/useT';
import { useAppTheme } from '../../theme/AppTheme';
import { inkOn } from '../../theme/ledThemes';
import { useStage } from '../../theme/responsive';
import { Fonts } from '../../theme/tokens';
import Icon from '../../ui/Icon';
import Piano from '../../ui/Piano';
import PPButton from '../../ui/PPButton';
import StaffChord from '../../ui/StaffChord';

export default function ChordLibraryView() {
  const { colors } = useAppTheme();
  const { isTablet } = useStage();
  const tr = useT();
  const [familyId, setFamilyId] = useState(CHORD_FAMILIES[0].id);
  const [typeId, setTypeId] = useState('major');
  const [rootIdx, setRootIdx] = useState(0);

  const chord = useMemo(() => buildChord(typeId, CHORD_ROOTS[rootIdx]), [typeId, rootIdx]);
  const spelled = useMemo(() => spellChord(chord), [chord]);
  const { lit, labels } = useMemo(() => ({
    lit: Object.fromEntries(chord.notes.map((n) => [n, chord.type.color])),
    labels: Object.fromEntries(spelled.map((n) => [n.midi, n.name])),
  }), [chord, spelled]);

  const hear = (type = typeId, root = rootIdx) => {
    pianoEngine.playChord(buildChord(type, CHORD_ROOTS[root]).notes, 70).catch(() => {});
  };
  const pickType = (id: string) => { setTypeId(id); hear(id); };
  // Opening a family used to leave the old family's chord on screen.
  const pickFamily = (f: ChordFamily) => {
    setFamilyId(f.id);
    if (!f.types.includes(typeId)) pickType(f.types[0]);
  };

  const ink = inkOn(chord.type.color);
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: isTablet ? 26 : 14 }}>
      {/* which chord */}
      <ScrollView style={{ width: isTablet ? 230 : 152, flexGrow: 0 }} showsVerticalScrollIndicator={false}>
        {CHORD_FAMILIES.map((fam) => {
          const open = familyId === fam.id;
          return (
            <View key={fam.id} style={{ marginBottom: isTablet ? 12 : 6 }}>
              <Pressable onPress={() => pickFamily(fam)} accessibilityRole="button" accessibilityState={{ expanded: open }}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: isTablet ? 12 : 7, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.line, borderBottomWidth: 4 }}>
                <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 18 : 15, color: colors.ink }}>{fam.name}</Text>
                <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
                  <Icon name="chevronDown" size={18} color={colors.inkSoft} />
                </View>
              </Pressable>
              {open && fam.types.map((id) => {
                const ct = chordTypeById(id);
                const on = typeId === id;
                return (
                  <Pressable key={id} onPress={() => pickType(id)} accessibilityRole="radio" accessibilityState={{ checked: on }}
                    style={{ marginTop: 3, marginLeft: 8, paddingVertical: isTablet ? 10 : 6, paddingHorizontal: 12, borderRadius: 11, backgroundColor: on ? ct.color : 'transparent' }}>
                    <Text style={{ fontFamily: Fonts.family.heavy, fontSize: isTablet ? 17 : 14.5, color: on ? inkOn(ct.color) : colors.inkSoft }}>{ct.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
      </ScrollView>

      <View style={{ flex: 1, gap: isTablet ? 20 : 7 }}>
        {/* built on which note */}
        <View style={{ flexDirection: 'row', gap: isTablet ? 8 : 5 }}>
          {CHORD_ROOTS.map((r, i) => {
            const on = i === rootIdx;
            return (
              <Pressable key={r.name} onPress={() => { setRootIdx(i); hear(typeId, i); }}
                accessibilityRole="radio" accessibilityState={{ checked: on }}
                accessibilityLabel={r.name.replace('♭', ' flat').replace('♯', ' sharp')}
                style={{ flex: 1, height: isTablet ? 52 : 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? chord.type.color : colors.surface, borderWidth: 2, borderColor: on ? chord.type.deep : colors.line }}>
                <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 20 : 16, color: on ? ink : colors.ink }}>{r.name}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* what it is */}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, gap: isTablet ? 12 : 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 58 : 34, lineHeight: isTablet ? 66 : 40, color: colors.ink }}>{chord.name}</Text>
              <View style={{ backgroundColor: chord.type.color, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 13 }}>
                <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 18 : 14, color: ink }}>{chord.type.punch}</Text>
              </View>
              <PPButton label={tr('pr.hearIt')} size="sm" variant="green" icon={<Icon name="play" size={14} color="#fff" />} onPress={() => hear()} />
            </View>
            <Text numberOfLines={2} style={{ fontFamily: Fonts.family.heavy, fontSize: isTablet ? 20 : 14.5, lineHeight: isTablet ? 28 : 19, color: colors.ink }}>{chord.type.line}</Text>
            <Text numberOfLines={2} style={{ fontFamily: Fonts.family.bold, fontSize: isTablet ? 17 : 13.5, lineHeight: isTablet ? 24 : 18, color: colors.inkSoft }}>{chord.type.steps}.</Text>
          </View>
          <View style={{ backgroundColor: colors.surface, borderRadius: 16, borderWidth: 2, borderColor: colors.line }}>
            <StaffChord chord={chord} width={isTablet ? 300 : 168} height={isTablet ? 176 : 98} />
          </View>
        </View>

        {/* how to play it */}
        <Piano low={60} high={84} lit={lit} labels={labels} height={isTablet ? 220 : 112} onPlay={(m) => pianoEngine.playMidi(m).catch(() => {})} />
      </View>
    </View>
  );
}
