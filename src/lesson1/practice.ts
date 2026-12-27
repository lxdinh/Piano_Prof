// Piano Professor — is the learner getting it?
//
// Follows one small practice, key by key, and answers three questions: was that
// the right key, do they need a nudge, and is it time to stop and explain again.
// No sound, no lights, no timers: the engine decides what to do with the answers.
import type { Practice } from './firstLesson';

/** A finger that brushes the next key along with the right one is not a mistake. */
const SMEAR_MS = 120;
/** A fistful of wrong keys is one mistake, not five. */
const BURST_MS = 350;

export type PressResult = 'hit' | 'done' | 'miss' | 'ignore';

const nameOf = (note: string) => note.replace(/\d/, '');

export class PracticeTracker {
  /** How many keys are right so far. */
  at = 0;
  misses = 0;
  /** Mistakes since the last right key. */
  missesHere = 0;
  private played: string[] = [];
  private lastHit = -Infinity;
  private lastMiss = -Infinity;

  constructor(readonly practice: Practice) {}

  get total(): number { return this.practice.kind === 'follow' ? this.practice.notes.length : this.practice.steps.length; }
  get finished(): boolean { return this.at >= this.total; }

  /** What to write on each step's chip. */
  get chips(): string[] {
    const p = this.practice;
    if (p.kind === 'follow') return p.notes.map(nameOf);
    return p.steps.map((names, i) => (names.length === 1 ? names[0] : String(i + 1)));
  }

  /** Keys to light for the learner right now. */
  get guide(): string[] {
    const p = this.practice;
    if (this.finished) return [];
    if (p.kind === 'follow') return [p.notes[this.at]];
    const open = p.show.filter((n) => this.fits(n));
    // Keys that can be found in any order glow together; an order glows in turn.
    return p.different ? open : open.slice(0, 1);
  }

  private fits(note: string): boolean {
    const p = this.practice;
    if (this.finished) return false;
    if (p.kind === 'follow') return note === p.notes[this.at];
    if (!p.steps[this.at].includes(nameOf(note))) return false;
    if (p.different === 'key') return !this.played.includes(note);
    if (p.different === 'name') return !this.played.some((n) => nameOf(n) === nameOf(note));
    return true;
  }

  press(note: string, t: number): PressResult {
    if (this.finished) return 'ignore';
    if (this.fits(note)) {
      if (t - this.lastMiss < SMEAR_MS && this.missesHere > 0) this.misses--;
      this.at++;
      this.missesHere = 0;
      this.lastHit = t;
      this.played.push(note);
      return this.finished ? 'done' : 'hit';
    }
    // Playing a key again that already counted is not wrong, just not new.
    if (this.practice.kind === 'find' && this.played.includes(note)) return 'ignore';
    if (t - this.lastHit < SMEAR_MS || t - this.lastMiss < BURST_MS) return 'ignore';
    this.lastMiss = t;
    this.misses++;
    this.missesHere++;
    return 'miss';
  }

  /** Two mistakes in the same spot: point at the right key. */
  get needsHint(): boolean { return this.missesHere === 2; }
  /** So many mistakes that another try at the same thing will not help. */
  get stuck(): boolean { return this.missesHere >= 4 || this.misses >= Math.max(4, Math.ceil(this.total * 0.6)); }
}
