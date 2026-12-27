// Piano Professor — the phone's "reduce motion" setting.
//
// Some learners get motion sick, and turn this on in their phone's
// accessibility settings. Idle movement (the floating penguin, popups that fly
// in) should stop for them. One shared subscription, however many use it.
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

let reduced = false;
let started = false;
const listeners = new Set<(on: boolean) => void>();

function publish(on: boolean) {
  if (on === reduced) return;
  reduced = on;
  listeners.forEach((l) => l(on));
}

function start() {
  if (started) return;
  started = true;
  try {
    AccessibilityInfo.isReduceMotionEnabled?.()?.then(publish)?.catch(() => {});
    AccessibilityInfo.addEventListener?.('reduceMotionChanged', publish);
  } catch {
    /* not available here: keep the default, motion on */
  }
}

export function useReducedMotion(): boolean {
  const [on, setOn] = useState(reduced);
  useEffect(() => {
    start();
    if (reduced !== on) setOn(reduced);
    listeners.add(setOn);
    return () => { listeners.delete(setOn); };
    // Subscribe once; `on` is only read to catch a change before mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return on;
}
