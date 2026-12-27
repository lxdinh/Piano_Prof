// Piano Professor — the teacher's recorded voice.
//
// Each line of the first lesson is a short recording (assets/audio/voice). What
// matters here is knowing exactly WHERE in the recording we are, because the
// piano plays along with it: a note that is a quarter of a second late is no
// longer "on the word". The player reports its position only a few times a
// second, so between reports the position is worked out from the clock.
import { Audio, AVPlaybackStatus } from 'expo-av';
import { VOICE } from './voiceMap';
import type { LineTiming } from '../lesson1/talk';

export interface VoiceClip {
  /** Milliseconds into the recording; carries on counting after it ends. */
  position(): number;
  /** Settles when the recording is over: false if it could not be played. */
  ended: Promise<boolean>;
  pause(): void;
  resume(): void;
  stop(): void;
}

/** Loaded lines, the least recently used first. Phones allow only a few dozen
 *  open players, and the piano needs most of them, so old lines are let go. */
const MAX_LOADED = 8;
const ready = new Map<string, Promise<Audio.Sound | null>>();

export function clipTiming(id: string): LineTiming | null {
  const v = VOICE[id];
  return v ? { ms: v.ms, words: v.words } : null;
}

function load(id: string): Promise<Audio.Sound | null> {
  const hit = ready.get(id);
  if (hit) { ready.delete(id); ready.set(id, hit); return hit; }
  const v = VOICE[id];
  const p = v
    ? Audio.Sound.createAsync(v.src, { shouldPlay: false, progressUpdateIntervalMillis: 100 })
      .then(({ sound }) => sound, () => null)
    : Promise.resolve(null);
  ready.set(id, p);
  while (ready.size > MAX_LOADED) {
    const [oldest, old] = ready.entries().next().value!;
    ready.delete(oldest);
    void old.then((sound) => sound?.unloadAsync().catch(() => undefined));
  }
  return p;
}

/** Get lines ready ahead of time, so the teacher never hesitates. */
export function preloadClips(ids: string[]): void {
  ids.forEach((id) => { void load(id); });
}

/** Let go of every recording (when the lesson is left). */
export async function unloadClips(): Promise<void> {
  const all = [...ready.values()];
  ready.clear();
  await Promise.all(all.map(async (p) => { await (await p)?.unloadAsync().catch(() => undefined); }));
}

export function playClip(id: string, volume = 1): VoiceClip {
  let base = 0;                       // position at the last report …
  let baseAt: number | null = null;   // … and when that was; null = standing still
  let over = false;
  let wantPlaying = true;
  let sound: Audio.Sound | null = null;
  let settle!: (ok: boolean) => void;
  const ended = new Promise<boolean>((r) => { settle = r; });
  const position = () => base + (baseAt === null ? 0 : Date.now() - baseAt);
  const anchor = (ms: number, moving: boolean) => { base = ms; baseAt = moving ? Date.now() : null; };

  const finish = (ok: boolean) => {
    if (over) return;
    over = true;
    clearTimeout(safety);
    // Notes may still ring after the last word, so the clock keeps going.
    anchor(position(), ok);
    sound?.setOnPlaybackStatusUpdate(null);
    settle(ok);
  };
  // A recording that never reports its end must not freeze the lesson.
  const length = VOICE[id]?.ms ?? 0;
  let safety = setTimeout(() => finish(true), length * 1.5 + 8000);

  void load(id).then(async (s) => {
    if (over) return;
    if (!s) { finish(false); return; }
    sound = s;
    s.setOnPlaybackStatusUpdate((st: AVPlaybackStatus) => {
      if (over) return;
      if (!st.isLoaded) { if (st.error) finish(false); return; }
      if (st.didJustFinish) { finish(true); return; }
      if (st.isPlaying) anchor(st.positionMillis, true);
    });
    try {
      await s.setStatusAsync({ positionMillis: 0, shouldPlay: wantPlaying, volume });
      if (!over && wantPlaying && baseAt === null) anchor(0, true);
    } catch { finish(false); }
  });

  return {
    position,
    ended,
    pause() {
      if (over) { anchor(position(), false); return; }
      wantPlaying = false;
      clearTimeout(safety);
      anchor(position(), false);
      sound?.pauseAsync().catch(() => undefined);
    },
    resume() {
      if (over) { anchor(position(), true); return; }
      wantPlaying = true;
      safety = setTimeout(() => finish(true), length * 1.5 + 8000);
      // Not loaded yet? Then loading finishes with a play of its own.
      sound?.playAsync().catch(() => finish(false));
    },
    stop() {
      sound?.stopAsync().catch(() => undefined);
      finish(true);
    },
  };
}
