// Piano Professor — BLE pairing: a REAL scan/connect to the ESP32 LED strip
// (same react-native-ble-plx path the Lesson uses, via HwFacade). No board
// nearby → the scan times out and we show an honest "not found", so the app
// never claims "Connected" without a real link.
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, View } from 'react-native';
import { useAppTheme } from '../theme/AppTheme';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import Icon from '../ui/Icon';
import Maestro from '../ui/Maestro';
import PPButton from '../ui/PPButton';
import Piano from '../ui/Piano';
import { Moment, ScreenHeader } from '../ui/Screen';
import { useReducedMotion } from '../ui/useReducedMotion';
import { friendlyBleError } from '../ble/friendlyError';
import { HwStatus } from '../lesson1/hal';
import { useHardware } from '../state/HardwareProvider';

type Phase = 'scan' | 'connecting' | 'success' | 'keysOnly' | 'recovery' | 'error';

/** In a browser the person picks the strip from the browser's own list. */
const WEB = Platform.OS === 'web';

function Radar() {
  const { colors } = useAppTheme();
  const still = useReducedMotion();
  const rings = [useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current, useRef(new Animated.Value(0)).current];
  useEffect(() => {
    if (still) return;
    const loops = rings.map((v, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 500),
        Animated.timing(v, { toValue: 1, duration: 1600, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
    // rings are stable useRef values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still]);
  return (
    <View style={{ width: 190, height: 190, alignItems: 'center', justifyContent: 'center' }}>
      {rings.map((v, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: 90, height: 90, borderRadius: 45,
          borderWidth: 3, borderColor: colors.sky,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.1] }) }],
        }} />
      ))}
      <View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: colors.sky, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="bluetooth" size={42} color="#fff" />
      </View>
    </View>
  );
}

// gentle rainbow sweep across the strip while celebrating a real connection
function useSweep(active: boolean, low: number, high: number): Record<number, string> {
  const [lit, setLit] = useState<Record<number, string>>({});
  useEffect(() => {
    if (!active) { setLit({}); return; }
    const cols = ['#FF4B4B', '#FF9600', '#F5B800', '#58CC02', '#5BB8E3', '#8B5CF6'];
    let head = low;
    const id = setInterval(() => {
      const next: Record<number, string> = {};
      for (let k = 0; k < 6; k++) {
        const m = head - k;
        if (m >= low && m <= high) next[m] = cols[k];
      }
      setLit(next);
      head = head >= high + 6 ? low : head + 1;
    }, 90);
    return () => clearInterval(id);
  }, [active, low, high]);
  return lit;
}

export default function Pair() {
  const { colors } = useAppTheme();
  const { go } = useRouter();
  const [errMsg, setErrMsg] = useState('');
  const { isTablet } = useStage();
  // The link is owned by HardwareProvider, not by this screen — leaving Pair
  // must not cancel the connection the firmware-update screen is about to use.
  const { hw, connect, bleDevice } = useHardware();
  const [phase, setPhase] = useState<Phase>('scan'); // onStatus below replays the current state at once
  const sweep = useSweep(phase === 'success', 60, 84);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const off = hw.onStatus((s: HwStatus) => {
      if (!mounted.current) return;
      if (s.state === 'connected' && s.lights === false) {
        setPhase('keysOnly');
      } else if (s.state === 'connected') {
        setPhase('success');
        try { hw.ledEffect('celebration', []); } catch { /* ignore */ }
      } else if (s.state === 'recovery') {
        // The board is alive but running only the factory image — it has no
        // LEDs and no note events until firmware is pushed to it. That is a
        // routing decision, not an error.
        setPhase('recovery');
      } else if (s.state === 'connecting') {
        setPhase(/scan|choosing/i.test(s.detail) ? 'scan' : 'connecting');
      } else if (s.state === 'error' || s.state === 'disconnected') {
        setPhase('error');
        setErrMsg(friendlyBleError(s.detail, WEB));
      }
    });
    connect().catch(() => { /* status listener shows the error */ });
    // Detach the listener only. The radio stays up: `led.connected` keeps
    // reflecting a link that is genuinely still live after we navigate away.
    return () => {
      mounted.current = false;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const retry = () => {
    setErrMsg('');
    setPhase('scan');
    connect().catch(() => {});
  };

  const header = <ScreenHeader close />;
  const art = isTablet ? 170 : 140;

  if (phase === 'success') {
    return (
      <Moment
        header={header} title="Your keys light up!"
        art={<Maestro mood="cheer" size={art} bg={colors.selGreen} ring={5} ringColor={colors.green} float />}
        body="Next, line the lights up with your keys. It takes about a minute."
        actions={<>
          <PPButton label="Line up the lights" size="md" variant="green" onPress={() => go('calibration')} />
          <PPButton label="Later" size="md" variant="ghost" onPress={() => go('home')} />
        </>}
      >
        <View style={{ width: '100%', marginTop: 4 }}>
          <Piano low={60} high={84} lit={sweep} height={isTablet ? 130 : 84} interactive={false} hideNoteNames />
        </View>
      </Moment>
    );
  }

  if (phase === 'keysOnly') {
    return (
      <Moment
        header={header} title="Your piano is connected"
        art={<Maestro mood="cheer" size={art} bg={colors.selGreen} ring={5} ringColor={colors.green} float />}
        body="Maestro can hear your keys. There is no light strip yet, so follow the lights on the screen."
        actions={<>
          <PPButton label="Start playing" size="md" variant="green" onPress={() => go('home')} />
          <PPButton label="Add the light strip" size="md" variant="ghost" onPress={retry} />
        </>}
      />
    );
  }

  if (phase === 'recovery') {
    return (
      <Moment
        header={header} title="Your light strip needs an update"
        art={<Maestro mood="teach" size={art} bg={colors.selGold} ring={5} ringColor={colors.gold} float />}
        body="We found it, but it can't light your keys until its software is installed."
        actions={<>
          <PPButton label="Update" size="md" variant="sky" onPress={() => go('firmwareUpdate', { device: bleDevice })} />
          <PPButton label="Not now" size="md" variant="ghost" onPress={() => go('home')} />
        </>}
      />
    );
  }

  if (phase === 'error') {
    return (
      <Moment
        header={header} title="No light strip connected"
        art={<Maestro mood="confused" size={art} bg={colors.surface2} />}
        body={errMsg}
        actions={<>
          <PPButton label="Try again" size="md" variant="sky" onPress={retry} />
          <PPButton label="Play without it" size="md" variant="ghost" onPress={() => go('home')} />
        </>}
      />
    );
  }

  const near = WEB ? 'computer' : 'phone';
  return (
    <Moment
      header={header} art={<Radar />}
      title={phase === 'connecting' ? 'Connecting…' : WEB ? 'Pick your light strip' : 'Looking for your light strip…'}
      body={phase === 'connecting' ? `Found it. Keep your ${near} close.`
        : WEB ? 'Your browser is showing a list. Choose the name that starts with Piano-Prof, then press Pair.'
          : 'Make sure it has power and is within a few steps of your phone.'}
    />
  );
}
