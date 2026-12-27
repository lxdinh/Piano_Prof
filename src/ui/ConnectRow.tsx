// Piano Professor — "My piano" on a lesson's start card: connect it, and prove it works.
//
// Once connected, any key the learner presses lights its own LED. That one press
// checks everything a lesson needs: keys heard, lights answering, and each light
// sitting over the right key.
import React, { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { friendlyBleError } from '../ble/friendlyError';
import { LED_RGB } from '../lesson1/data';
import { useRouter } from '../nav/Router';
import { useHardware } from '../state/HardwareProvider';
import { useAppTheme } from '../theme/AppTheme';
import { Fonts } from '../theme/tokens';
import PPButton from './PPButton';

const WEB = Platform.OS === 'web';

export default function ConnectRow() {
  const { colors } = useAppTheme();
  const { go } = useRouter();
  const { hw, status, connect } = useHardware();
  const [heard, setHeard] = useState('');
  const on = status.state === 'connected';
  const lights = on && status.lights !== false;

  useEffect(() => {
    if (!on) { setHeard(''); return; }
    const [r, g, b] = LED_RGB.green;
    const offs = [
      hw.onNoteOn((note) => { setHeard(note.replace(/\d+$/, '')); hw.ledOn(note, r, g, b); }),
      hw.onNoteOff((note) => hw.ledOff(note)),
    ];
    return () => { offs.forEach((off) => off()); hw.ledClear(); };
  }, [hw, on]);

  const text = status.state === 'connecting'
    ? (WEB && status.detail === 'Choosing' ? 'Pick the name that starts with Piano-Prof in the list, then press Pair.'
      : status.detail === 'Reconnecting' ? 'Lost your light strip. Trying to get it back…' : 'Looking for your light strip…')
    : status.state === 'error' || status.state === 'disconnected' ? friendlyBleError(status.detail, WEB)
      : status.state === 'recovery' ? 'Your light strip needs its software updated first.'
        : !on ? 'Your light strip is not connected yet.'
          : heard ? (lights ? `Heard your ${heard}. Did the light above it come on?` : `Heard your ${heard}. You are ready.`)
            : lights ? 'Connected. Press any key: the light above it should come on.'
              : `${status.detail} is connected. Press any key to test it.`;
  const dot = on ? colors.green : status.state === 'connecting' ? colors.gold : colors.inkFaint;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 40 }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: dot }} />
      <Text numberOfLines={3} accessibilityLiveRegion="polite" style={{ flexShrink: 1, fontFamily: Fonts.family.bold, fontSize: 13, lineHeight: 18, color: colors.inkSoft }}>{text}</Text>
      {status.state === 'recovery' && <PPButton label="Update" size="sm" variant="sky" onPress={() => go('pair')} />}
      {!on && status.state !== 'connecting' && status.state !== 'recovery' && (
        <PPButton label="Connect" size="sm" variant="sky" onPress={() => { connect().catch(() => { /* the text above says why */ }); }} />
      )}
      {lights && !!heard && <PPButton label="Line up the lights" size="sm" variant="ghost" onPress={() => go('calibration')} />}
    </View>
  );
}
