// Piano Professor — premium perks (pure, testable).
//
// The goal is the thing a paywall usually gets wrong: making someone GLAD they
// paid, and keeping them practising afterwards. Two mechanisms do the work.
//  · An immediate win at the moment of purchase. Post-purchase rationalization:
//    people resolve the discomfort of spending by valuing what they bought, but
//    only if the value is felt right away — hence the welcome bonus.
//  · Perks felt in EVERY session (unlimited hearts, double XP), so the
//    subscription keeps justifying itself instead of fading into the background.
import { Profile } from './content';
import { nowMs } from '../services/dateKey';

/** Gems granted once, the moment premium is unlocked. */
export const PREMIUM_WELCOME_GEMS = 250;

/**
 * The first-week plan on the welcome screen — a concrete commitment device.
 * Every day names something that exists in the app (see data/lessonCatalog.ts).
 */
export const PREMIUM_PLAN: { day: number; title: string }[] = [
  { day: 1, title: 'Take your first lesson' },
  { day: 2, title: 'Play your first 3 notes' },
  { day: 3, title: 'Learn Twinkle Twinkle' },
  { day: 4, title: 'Play loud and soft' },
  { day: 5, title: 'Your first four chords' },
  { day: 6, title: 'Bring in your left hand' },
  { day: 7, title: 'Learn Ode to Joy' },
];

/** Has this profile already collected the welcome bonus? */
export function hasPremiumWelcome(p: Profile): boolean {
  return p.premiumGrantedAt != null;
}

/**
 * Grant the one-time premium welcome bonus. Idempotent — guarded by
 * `premiumGrantedAt`, so re-entering the screen (or resubscribing) can never
 * pay twice.
 */
export function applyPremiumWelcome(p: Profile, now = nowMs()): Profile {
  if (hasPremiumWelcome(p)) return p;
  return { ...p, gems: p.gems + PREMIUM_WELCOME_GEMS, premiumGrantedAt: now };
}
