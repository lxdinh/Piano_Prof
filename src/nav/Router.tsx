// Piano Professor — lightweight screen router (port of the prototype's PPApp
// go/back/history/toast model). Kept intentionally simple; the nav rail lives
// inside the tab screens via <Shell>.
import React, {
  createContext, useContext, useState, useRef, useCallback, useMemo, useEffect,
} from 'react';
import { View, Text, Animated, BackHandler } from 'react-native';
import { useAppTheme } from '../theme/AppTheme';
import { Fonts } from '../theme/tokens';
import * as ambient from '../audio/ambient';
import Stage from './Stage';
import RewardPopup, { Reward, RewardKind } from '../ui/RewardPopup';

// Screens where the relaxed background piano should stay quiet.
const AMBIENT_QUIET = new Set(['lesson', 'practice', 'songPlayer', 'reviewScore']);

// The four rail tabs. Moving between them is switching rooms, not going deeper,
// so it starts the back trail over instead of adding to it.
const TABS = new Set(['home', 'songs', 'practice', 'profile']);

export type ScreenName = string;
export type ScreenParams = Record<string, any>;
export type ScreenRegistry = Record<ScreenName, React.ComponentType>;

interface RouterAPI {
  screen: ScreenName;
  params: ScreenParams;
  go: (name: ScreenName, params?: ScreenParams) => void;
  back: () => void;
  /** Like `go`, but the current screen is not left behind to come back to —
   *  for steps that are over once done (signing in, a finished calibration). */
  replace: (name: ScreenName, params?: ScreenParams) => void;
  toast: (msg: string) => void;
  /** Pop "+N 💎" over the screen when something is earned (see RewardPopup). */
  reward: (kind: RewardKind, amount: number) => void;
}

const Ctx = createContext<RouterAPI | null>(null);

export function RouterProvider({ screens, initial = 'splash', behind }: {
  screens: ScreenRegistry; initial?: ScreenName;
  /** Where "back" leads from the first screen; nowhere if left out. */
  behind?: ScreenName;
}) {
  const { colors } = useAppTheme();
  const [screen, setScreen] = useState<ScreenName>(initial);
  const [params, setParams] = useState<ScreenParams>({});
  const historyRef = useRef<{ screen: ScreenName; params: ScreenParams }[]>(behind ? [{ screen: behind, params: {} }] : []);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const rewardSeq = useRef(0);
  const fade = useRef(new Animated.Value(1)).current;

  const swap = useCallback((name: ScreenName, p: ScreenParams) => {
    fade.setValue(0);
    setScreen(name);
    setParams(p);
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [fade]);

  // Refs, so go/back stay the same functions for the app's whole life: screens
  // hold on to them inside timers and lesson callbacks.
  const here = useRef({ screen, params });
  here.current = { screen, params };

  const replace = useCallback((name: ScreenName, p: ScreenParams = {}) => {
    if (TABS.has(name)) historyRef.current = name === 'home' ? [] : [{ screen: 'home', params: {} }];
    swap(name, p);
  }, [swap]);

  const go = useCallback((name: ScreenName, p: ScreenParams = {}) => {
    if (TABS.has(name)) {
      // Tapping the tab you are already on used to stack up copies of it.
      if (here.current.screen === name && !Object.keys(p).length) return;
      replace(name, p);
      return;
    }
    historyRef.current.push(here.current);
    swap(name, p);
  }, [replace, swap]);

  const back = useCallback(() => {
    const prev = historyRef.current.pop();
    if (prev) swap(prev.screen, prev.params);
  }, [swap]);

  // Android's back button or edge swipe. Without this it closed the app from
  // any screen, mid-lesson included. At the end of the trail we return false,
  // which leaves the app the way Android users expect.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!historyRef.current.length) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const reward = useCallback((kind: RewardKind, amount: number) => {
    if (amount <= 0) return;
    const id = ++rewardSeq.current;
    setRewards((rs) => [...rs, { id, kind, amount }]);
  }, []);
  const clearReward = useCallback((id: number) => {
    setRewards((rs) => rs.filter((r) => r.id !== id));
  }, []);

  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current); }, []);

  // Ambient relaxed piano everywhere except the lesson/practice players.
  useEffect(() => { ambient.kick(); }, []);
  useEffect(() => { ambient.setSuppressed(AMBIENT_QUIET.has(screen)); }, [screen]);

  const api = useMemo<RouterAPI>(() => ({ screen, params, go, back, replace, toast, reward }), [screen, params, go, back, replace, toast, reward]);
  const Comp = screens[screen] ?? Missing;

  return (
    <Ctx.Provider value={api}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {/* The whole UI renders at a fixed canvas and is scaled to fit here. */}
        <Stage>
          <Animated.View style={{ flex: 1, opacity: fade }}>
            <Comp />
          </Animated.View>
        </Stage>
        <RewardPopup rewards={rewards} onDone={clearReward} />
        {toastMsg && (
          <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', bottom: 26, paddingHorizontal: 24, left: 0, right: 0, alignItems: 'center' }}>
            <Text style={{
              backgroundColor: '#2B2722', color: '#fff', paddingVertical: 13, paddingHorizontal: 24,
              borderRadius: 16, fontFamily: Fonts.family.bold, fontSize: 16, overflow: 'hidden', textAlign: 'center',
            }}>{toastMsg}</Text>
          </View>
        )}
      </View>
    </Ctx.Provider>
  );
}

function Missing() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.ink, fontFamily: Fonts.family.bold }}>Missing screen</Text>
    </View>
  );
}

/**
 * Let a screen answer Android's back button itself, for as long as it is up:
 * a firmware update that must not be interrupted, a step to undo first. Return
 * true when it has been dealt with.
 */
export function useHardwareBack(handler: () => boolean) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    // Last added is asked first, so a screen always wins over the router.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => latest.current());
    return () => sub.remove();
  }, []);
}

export function useRouter(): RouterAPI {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRouter must be used inside <RouterProvider>');
  return v;
}
