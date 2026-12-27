// Piano Professor — Practice tab: chord library, circle of fifths, free play.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, LayoutChangeEvent } from 'react-native';

import Shell from '../nav/Shell';
import * as pianoEngine from '../audio/pianoEngine';
import { midiToNote, noteToMidi } from '../lesson1/data';
import { useApp } from '../state/AppState';
import { useHardware } from '../state/HardwareProvider';
import { hexToRgb, ledThemeById, ledThemeColor } from '../theme/ledThemes';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import Piano from '../ui/Piano';
import { Segmented } from '../ui/atoms';
import ChordLibraryView from './practice/ChordLibraryView';
import CircleTrainer from './practice/CircleTrainer';

/**
 * Free play: a keyboard as tall as the screen allows. Keys light in the colours
 * chosen under Light settings, here and on a connected strip, whichever piano
 * the notes come from.
 */
function FreePlay() {
  const { led } = useApp();
  const { hw } = useHardware();
  const [h, setH] = useState(0);
  const [lit, setLit] = useState<Record<number, string>>({});
  const theme = useRef(ledThemeById(led.theme));
  theme.current = ledThemeById(led.theme);

  const down = useCallback((m: number) => {
    const c = ledThemeColor(theme.current, m);
    const [r, g, b] = hexToRgb(c);
    setLit((l) => ({ ...l, [m]: c }));
    hw.ledOn(midiToNote(m), r, g, b);
  }, [hw]);
  const up = useCallback((m: number) => {
    setLit((l) => { const n = { ...l }; delete n[m]; return n; });
    hw.ledOff(midiToNote(m));
  }, [hw]);

  // The learner's own piano makes its own sound; only its lights are ours.
  useEffect(() => {
    if (!led.connected) return;
    const offs = [hw.onNoteOn((n) => down(noteToMidi(n))), hw.onNoteOff((n) => up(noteToMidi(n)))];
    return () => offs.forEach((f) => f());
  }, [hw, led.connected, down, up]);
  useEffect(() => () => hw.ledClear(), [hw]);

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }} onLayout={(e: LayoutChangeEvent) => setH(e.nativeEvent.layout.height)}>
      {h > 0 && (
        <Piano
          low={48} high={84} height={Math.min(h, 420)} lit={lit} octaveLabels
          onPressIn={(m) => { pianoEngine.playMidi(m).catch(() => {}); down(m); }} onPressOut={up}
        />
      )}
    </View>
  );
}

export default function Practice() {
  const tr = useT();
  const { isTablet } = useStage();
  const [tab, setTab] = useState('chords');

  return (
    <Shell active="practice" scroll={false}>
      <View style={{ flex: 1, paddingHorizontal: isTablet ? 24 : 14, paddingVertical: isTablet ? 20 : 8, gap: isTablet ? 20 : 8 }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'chords', label: tr('pr.chords') },
            { value: 'circle', label: 'Circle of fifths' },
            { value: 'free', label: tr('pr.free') },
          ]}
        />
        {tab === 'chords' && <ChordLibraryView />}
        {tab === 'circle' && <CircleTrainer />}
        {tab === 'free' && <FreePlay />}
      </View>
    </Shell>
  );
}
