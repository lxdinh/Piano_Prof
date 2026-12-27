// Piano Professor — LED calibration: teach the app where the strip actually sits.
//
// This screen used to be a mock. It showed four steps, lit two fake dots on the
// on-screen piano, and finished by setting `calibrated: true` — while the real
// mapping stayed hardcoded at `ledIndex = midi − 36`. Mount the strip off-centre
// and every lesson lit the wrong key, with a "calibration" flow that did nothing
// about it.
//
// The real flow: light ONE physical LED, ask the learner to press the key beneath
// it, and record the pair. Three anchors along the strip pin down both where it
// starts and how its LED pitch lines up with the keys.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useHardware } from '../state/HardwareProvider';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { Fonts } from '../theme/tokens';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import Piano from '../ui/Piano';
import Screen, { Moment, ScreenHeader } from '../ui/Screen';
import * as pianoEngine from '../audio/pianoEngine';
import { CAL_POSITIONS, CAL_STEPS } from '../ble/constants';
import {
  CalibrationAnchor, anchorsUsable, clearAnchors, saveAnchors, targetLedIndex,
} from '../ble/calibration';
import { KEY_LOW_MIDI, KEY_HIGH_MIDI, noteToMidi } from '../lesson1/data';

/** Strip length to assume before the board has reported its own. */
const FALLBACK_LED_COUNT = 60;

const PROMPT = [
  'One light is on at the left end of your strip. Press the key right under it.',
  'Now a light in the middle. Press the key under it.',
  'Last one, at the right end. Press the key under it.',
];

export default function Calibration() {
  const { colors } = useAppTheme();
  const { setLed } = useApp();
  const { hw, status } = useHardware();
  const { replace } = useRouter();
  const { isTablet } = useStage();

  const [step, setStep] = useState(0);
  const [anchors, setAnchors] = useState<CalibrationAnchor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const anchorsRef = useRef<CalibrationAnchor[]>([]);
  const stepRef = useRef(0);

  const live = status.state === 'connected';
  const ledCount = hw.ledCount ?? FALLBACK_LED_COUNT;
  const done = step >= CAL_STEPS;
  const targetLed = targetLedIndex(step, ledCount, CAL_POSITIONS);

  // Light the dot for the current step, and always leave the strip dark on exit.
  useEffect(() => {
    if (done) { hw.calibrateLight(null); return; }
    hw.calibrateLight(targetLed);
  }, [hw, targetLed, done]);

  useEffect(() => () => { hw.calibrateLight(null); }, [hw]);

  const record = useCallback((midi: number) => {
    const i = stepRef.current;
    if (i >= CAL_STEPS) return;
    if (midi < KEY_LOW_MIDI || midi > KEY_HIGH_MIDI) return;

    const next = [
      ...anchorsRef.current.filter((a) => a.midiNote !== midi),
      { midiNote: midi, ledIndex: targetLedIndex(i, ledCount, CAL_POSITIONS) },
    ];
    anchorsRef.current = next;
    setAnchors(next);
    setError(null);
    stepRef.current = i + 1;
    setStep(i + 1);
  }, [ledCount]);

  // A real key press on the board is the primary input; the on-screen piano is
  // the fallback for someone setting up without the piano to hand.
  useEffect(() => hw.onNoteOn((note) => record(noteToMidi(note))), [hw, record]);

  const finish = useCallback(async () => {
    if (!anchorsUsable(anchorsRef.current)) {
      // Two presses on the same key, or right-to-left, cannot describe a strip.
      setError('Those keys don’t line up left-to-right. Start again: one key per light, moving from left to right.');
      anchorsRef.current = [];
      setAnchors([]);
      stepRef.current = 0;
      setStep(0);
      return;
    }
    await saveAnchors(anchorsRef.current);
    setLed({ calibrated: true });
    // Replaced, not stacked: going back should not land in a finished setup.
    replace('ledSettings');
  }, [replace, setLed]);

  const restart = useCallback(async () => {
    await clearAnchors();
    anchorsRef.current = [];
    setAnchors([]);
    stepRef.current = 0;
    setStep(0);
    setError(null);
    setLed({ calibrated: false });
  }, [setLed]);

  if (done) {
    return (
      <Moment
        header={<ScreenHeader />} title="All three dots recorded"
        art={<Maestro mood="cheer" size={isTablet ? 170 : 140} bg={colors.selGreen} ring={5} ringColor={colors.green} float />}
        body="Save it, and lessons will light exactly the right keys."
        actions={<>
          <PPButton label="Finish" size="md" variant="green" onPress={finish} />
          <PPButton label="Start over" size="md" variant="ghost" onPress={restart} />
        </>}
      />
    );
  }

  return (
    <Screen title="Line up the lights" contentStyle={{ justifyContent: 'space-between', gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
        <Maestro mood="teach" size={isTablet ? 130 : 96} bg={colors.surface2} float />
        <View style={{ flex: 1, gap: 8 }}>
          {/* One dot per key press, matching the three lights on the strip. */}
          <View style={{ flexDirection: 'row', gap: 8 }} accessible accessibilityLabel={`Dot ${step + 1} of ${CAL_STEPS}`}>
            {Array.from({ length: CAL_STEPS }, (_, i) => (
              <View key={i} style={{
                width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
                backgroundColor: i < step ? colors.green : i === step ? colors.sky : colors.surface2,
                borderWidth: 2, borderColor: i <= step ? 'transparent' : colors.line,
              }}>
                {i < step
                  ? <Icon name="check" size={15} color="#fff" />
                  : <Text style={{ fontFamily: Fonts.family.black, fontSize: 14, color: i === step ? '#fff' : colors.inkFaint }}>{i + 1}</Text>}
              </View>
            ))}
          </View>
          <Text style={{ fontFamily: Fonts.family.heavy, fontSize: isTablet ? 22 : 17, lineHeight: isTablet ? 30 : 23, color: colors.ink }}>
            {PROMPT[step]}
          </Text>
          {!live && (
            <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13.5, color: colors.goldInk }}>
              No board connected, so no light will come on. Connect your light strip first, then come back here.
            </Text>
          )}
          {error && (
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: Fonts.family.bold, fontSize: 14, color: colors.errorInk }}>{error}</Text>
          )}
        </View>
      </View>

      <Piano
        low={KEY_LOW_MIDI} high={KEY_HIGH_MIDI} lit={{}} height={isTablet ? 220 : 122} interactive
        onPlay={(m) => { pianoEngine.playMidi(m).catch(() => {}); record(m); }}
      />

      <View style={{ flexDirection: 'row' }}>
        <PPButton
          label={anchors.length ? 'Start over' : 'Skip for now'} size="sm" variant="ghost"
          onPress={anchors.length ? restart : () => replace('ledSettings')}
        />
      </View>
    </Screen>
  );
}
