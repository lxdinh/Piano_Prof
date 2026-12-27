// Piano Professor — app state (family profiles, premium, LED, sound).
// Mirrors the prototype's threaded `ctx` object (app.jsx / phone-tabs.jsx),
// backed by AsyncStorage so a household's profiles + progress persist.

import React, {
  createContext, useContext, useEffect, useMemo, useRef, useState, useCallback,
} from 'react';
import { AppState as RNAppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Profile, PROFILES_SEED } from '../data/content';
import { applyCompletion, applyDayRollover, applyHeartRefill, liveStreak } from '../data/progress';
import { applyClaim } from '../data/quests';
import { applyPurchase, canBuy, ShopItem } from '../data/shop';
import { applyChestOpen, canOpenChest, chestTier } from '../data/chest';
import * as trustedTime from '../services/trustedTime';
import { useBilling } from '../billing/BillingProvider';
import { resolveSeats } from '../billing/entitlement';

/** Premium perk: Double XP on every lesson. */
export const PREMIUM_XP_MULTIPLIER = 2;

const STORAGE_KEY = 'pp.appstate.v1';
export const MAX_PROFILES = 5;

export interface LedState {
  connected: boolean;
  brightness: number;
  theme: string;
  calibrated: boolean;
}

export interface AppState {
  ready: boolean;
  profiles: Profile[];
  activeId: string | null;
  activeProfile: Profile | null;
  /** The active profile's streak as it stands today (0 once it has lapsed). */
  streak: number;
  setActive: (id: string) => void;
  addProfile: (p: Omit<Profile, 'id'>) => string;
  updateProfile: (id: string, patch: Partial<Profile>) => void;
  removeProfile: (id: string) => void;
  updateActive: (patch: Partial<Profile>) => void;
  /** Replace the whole household (used when a synced account restores data). */
  importAll: (profiles: Profile[], activeId: string | null, premium: boolean) => void;
  completeItem: (itemId: string, stars: number, xp: number) => void;
  claimQuest: (questId: string) => void;
  /** Open today's free chest. Returns gems won, or 0 if already opened. */
  openChest: () => number;
  /** Spend gems in the shop. Returns true if the purchase went through. */
  buyShopItem: (id: ShopItem['id']) => boolean;
  loseHeart: () => void;
  refillHearts: () => void;
  /**
   * Does the ACTIVE profile have paid access? Derived from the store
   * entitlement and which profiles hold its seats — it is no longer a flag any
   * screen can set, because a button that grants Premium is not a business
   * model. Purchase through `useBilling()`.
   */
  premium: boolean;
  /** Profile ids covered by the subscription (empty when not subscribed). */
  seatHolders: string[];
  led: LedState;
  setLed: (patch: Partial<LedState>) => void;
  muted: boolean;
  setMuted: (v: boolean) => void;
  ambient: boolean;
  setAmbient: (v: boolean) => void;
  /** Maestro reads lessons aloud. Separate from `muted`: with a real piano the
   *  app's own notes are the part to switch off, not the teacher. */
  voice: boolean;
  setVoice: (v: boolean) => void;
}

const Ctx = createContext<AppState | null>(null);

let idSeq = 0;
const newId = () => `p${Date.now().toString(36)}${(idSeq++).toString(36)}`;

interface Persisted {
  profiles: Profile[];
  activeId: string | null;
  /** Legacy. Written by builds where Premium was a self-granted local flag;
   *  still parsed so old payloads don't break, never read for access. */
  premium?: boolean;
  /** Device settings. Absent in saves written before these were remembered. */
  settings?: {
    muted?: boolean; ambient?: boolean; voice?: boolean;
    ledBrightness?: number; ledTheme?: string;
  };
}

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  // Real installs start EMPTY so the first thing a family sees is their own
  // profile, not three strangers' streaks. The demo household stays available
  // in development for screenshots and manual testing.
  const [profiles, setProfiles] = useState<Profile[]>(() =>
    (__DEV__ ? JSON.parse(JSON.stringify(PROFILES_SEED)) as Profile[] : []));
  const [activeId, setActiveId] = useState<string | null>(null);
  // Premium is READ from billing, never written here. The old local boolean
  // survived a reinstall, synced between devices and could be flipped by any
  // screen — none of which a real subscription does.
  const { seats, assigned } = useBilling();
  const [led, setLedState] = useState<LedState>({ connected: false, brightness: 80, theme: 'rainbow', calibrated: false });
  const [muted, setMuted] = useState(false);
  const [ambient, setAmbient] = useState(true);
  const [voice, setVoice] = useState(true);
  const hydrated = useRef(false);

  // hydrate
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const p = JSON.parse(raw) as Persisted;
          if (Array.isArray(p.profiles) && p.profiles.length) {
            // apply elapsed timed heart refills on boot
            // Trusted clock + tamper guard: hearts accrue only over real time.
            const now = trustedTime.now();
            const sus = trustedTime.isSuspicious();
            const today = trustedTime.todayKey();
            setProfiles(p.profiles.map((pr) => applyDayRollover(applyHeartRefill(pr, now, sus), today, sus)));
          }
          if (p.activeId) setActiveId(p.activeId);
          // Sound and light choices used to reset to their defaults on every
          // launch, so a muted app came back playing music.
          const st = p.settings;
          if (st) {
            if (typeof st.muted === 'boolean') setMuted(st.muted);
            if (typeof st.ambient === 'boolean') setAmbient(st.ambient);
            if (typeof st.voice === 'boolean') setVoice(st.voice);
            setLedState((cur) => ({
              ...cur,
              brightness: st.ledBrightness ?? cur.brightness,
              theme: st.ledTheme ?? cur.theme,
            }));
          }
          // A persisted `premium` from an older build is intentionally NOT
          // restored — it was device-local and self-granted. The store is the
          // only thing that decides paid access now.
        }
      } catch {
        /* ignore — fall back to seed */
      } finally {
        hydrated.current = true;
        setReady(true);
      }
    })();
  }, []);

  // persist
  useEffect(() => {
    if (!hydrated.current) return;
    const data: Persisted = {
      profiles, activeId,
      settings: { muted, ambient, voice, ledBrightness: led.brightness, ledTheme: led.theme },
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
  }, [profiles, activeId, muted, ambient, voice, led.brightness, led.theme]);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeId) ?? null,
    [profiles, activeId],
  );

  // Who the subscription covers. Seats fill from explicit assignment first, then
  // household order, so a fresh purchase is useful before anyone assigns
  // anything — and an Individual plan covers exactly one profile, not all five.
  const seatHolders = useMemo(
    () => resolveSeats(profiles.map((p) => p.id), assigned, seats),
    [profiles, assigned, seats],
  );
  const premium = activeId != null && seatHolders.includes(activeId);

  const streak = activeProfile ? liveStreak(activeProfile, premium) : 0;

  const setActive = useCallback((id: string) => setActiveId(id), []);

  const addProfile = useCallback((p: Omit<Profile, 'id'>) => {
    const id = newId();
    setProfiles((ps) => (ps.length >= MAX_PROFILES ? ps : [...ps, { ...p, id }]));
    return id;
  }, []);

  const updateProfile = useCallback((id: string, patch: Partial<Profile>) => {
    setProfiles((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  const removeProfile = useCallback((id: string) => {
    setProfiles((ps) => ps.filter((p) => p.id !== id));
    setActiveId((cur) => (cur === id ? null : cur));
  }, []);

  // NOTE: read activeId from closure (deps) — never call setProfiles inside a
  // setActiveId updater; updaters must stay pure (dev mode double-invokes them).
  const updateActive = useCallback((patch: Partial<Profile>) => {
    if (!activeId) return;
    setProfiles((ps) => ps.map((p) => (p.id === activeId ? { ...p, ...patch } : p)));
  }, [activeId]);

  // `nextPremium` is accepted for wire compatibility with the sync blob but
  // deliberately ignored: entitlement comes from the store, not from whatever a
  // synced device once believed. Restoring a backup must not mint a
  // subscription — that is what "Restore purchases" is for.
  const importAll = useCallback((next: Profile[], nextActive: string | null, _nextPremium: boolean) => {
    if (Array.isArray(next) && next.length) setProfiles(next);
    setActiveId(nextActive ?? null);
  }, []);

  const completeItem = useCallback((itemId: string, stars: number, xp: number) => {
    if (!activeId) return;
    // Premium earns Double XP; a tampered device clock defers the day rollover
    // so a forward jump can't mint streak days or reset quests.
    const opts = {
      now: trustedTime.now(),
      xpMultiplier: premium ? PREMIUM_XP_MULTIPLIER : 1,
      premium,
      deferDayRewards: trustedTime.isSuspicious(),
    };
    setProfiles((ps) => ps.map((p) => (p.id === activeId
      ? applyCompletion(p, itemId, stars, xp, trustedTime.todayKey(), opts) : p)));
  }, [activeId, premium]);

  const claimQuest = useCallback((questId: string) => {
    if (!activeId) return;
    setProfiles((ps) => ps.map((p) => (p.id === activeId
      ? applyClaim(p, questId, trustedTime.todayKey()) : p)));
  }, [activeId]);

  /** Open today's free chest. Returns the gems won, or 0 if unavailable. */
  const openChest = useCallback((): number => {
    const p = profiles.find((x) => x.id === activeId);
    const day = trustedTime.todayKey();
    const sus = trustedTime.isSuspicious();
    if (!p || !canOpenChest(p, day, sus)) return 0;
    const won = chestTier(p.id, day).gems;
    setProfiles((ps) => ps.map((x) => (x.id === activeId ? applyChestOpen(x, day, sus) : x)));
    return won;
  }, [profiles, activeId]);

  const buyShopItem = useCallback((id: ShopItem['id']): boolean => {
    const p = profiles.find((x) => x.id === activeId);
    if (!p || !canBuy(p, id)) return false;
    setProfiles((ps) => ps.map((x) => (x.id === activeId ? applyPurchase(x, id) : x)));
    return true;
  }, [profiles, activeId]);

  const loseHeart = useCallback(() => {
    if (!activeId) return;
    if (premium) return; // Premium perk: unlimited hearts — never blocked mid-practice.
    setProfiles((ps) => ps.map((p) => (p.id === activeId
      ? { ...p, hearts: Math.max(0, p.hearts - 1), heartsAt: p.heartsAt ?? trustedTime.now() }
      : p)));
  }, [activeId, premium]);

  const refillHearts = useCallback(() => {
    if (!activeId) return;
    setProfiles((ps) => ps.map((p) => (p.id === activeId ? { ...p, hearts: 5, heartsAt: undefined } : p)));
  }, [activeId]);

  const setLed = useCallback((patch: Partial<LedState>) => {
    setLedState((cur) => ({ ...cur, ...patch }));
  }, []);

  // Timed heart refills used to be applied ONLY at hydration, so a learner who
  // ran out and kept the app open never got a heart back — they had to restart
  // the app to collect what the clock already owed them. Re-check on a timer and
  // whenever the app comes back to the foreground (where a backgrounded app
  // silently accrues the most).
  useEffect(() => {
    const tick = () => {
      const now = trustedTime.now();
      const sus = trustedTime.isSuspicious();
      const today = trustedTime.todayKey();
      setProfiles((ps) => {
        const next = ps.map((p) => applyDayRollover(applyHeartRefill(p, now, sus), today, sus));
        // Both return the SAME object when nothing is owed, so this
        // keeps the timer from re-rendering the whole tree every minute.
        return next.some((p, i) => p !== ps[i]) ? next : ps;
      });
    };
    const timer = setInterval(tick, 60_000);
    const sub = RNAppState.addEventListener('change', (s) => { if (s === 'active') tick(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);

  const value = useMemo<AppState>(() => ({
    ready, profiles, activeId, activeProfile, streak,
    setActive, addProfile, updateProfile, removeProfile, updateActive, importAll,
    completeItem, claimQuest, openChest, buyShopItem, loseHeart, refillHearts,
    premium, seatHolders, led, setLed, muted, setMuted, ambient, setAmbient,
    voice, setVoice,
  }), [ready, profiles, activeId, activeProfile, streak, setActive, addProfile, updateProfile,
    removeProfile, updateActive, importAll, completeItem, claimQuest, openChest, buyShopItem, loseHeart, refillHearts, premium, seatHolders, led, setLed, muted, ambient, voice]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside <AppStateProvider>');
  return v;
}
