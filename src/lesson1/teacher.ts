// Piano Professor — the teacher of the recorded first lesson.
//
// One small bite at a time: he talks and plays at once, the learner tries it,
// and what happens next depends on how that went.
//
//   got it                  → a word of praise, on to the next bite
//   a slip or two           → the right key is pointed out, carry on
//   stuck                   → once more, slower and simpler
//   still stuck, or "later" → leave it, keep the lesson moving, come back to it
//
// The engine decides which segment is up; this file runs the segment.
import * as pianoEngine from '../audio/pianoEngine';
import { preloadClips, unloadClips } from '../audio/voiceClips';
import { LED_RGB, Segment, noteToMidi } from './data';
import { BITES, Bite, BiteId, REACTIONS, Reaction, TALKS } from './firstLesson';
import type { EngineUI, PracticeCtl } from './engine';
import type { HwFacade } from './hal';
import { PracticeTracker } from './practice';
import { TalkEvent, TalkLine, parseTalk } from './talk';
import { SpareVoice, TalkHandle, playTalk } from './talkPlayer';

/** What the teacher needs from the lesson engine. */
export interface TeacherHost {
  ui: EngineUI;
  hal: HwFacade;
  /** The device's own voice, for a line with no recording. */
  spare: SpareVoice;
  silent(): boolean;
  paused(): boolean;
  /** Hear the learner's keys (null = stop listening). */
  listen(down: ((note: string, t: number) => void) | null): void;
  /** What the skip button does right now. */
  onSkip(fn: (() => void) | null): void;
  wrongKey(note: string): void;
  rightKey(): void;
}

type Outcome = 'got' | 'stuck' | 'later' | 'skipped' | 'left';

const TEACHER_VOLUME = 0.5;
/** Three notes at once are louder than one. */
const CHORD_VOLUME = 0.36;
/** No key pressed for this long: show it once more. */
const IDLE_MS = 12000;
/** The light goes out on a press and comes back, so "E, E" looks like two. */
const RELIGHT_MS = 140;
const SOON = 0.18;
/** How long praise waits for a sentence that is still being said. */
const LAST_WORDS_MS = 900;

export class Teacher {
  /** Left for later, oldest first, and how often each was already revisited. */
  private queue: { id: BiteId; revisits: number }[] = [];
  /** Still shaky at the end: worth practising next time. */
  kept: string[] = [];
  private lastBite: BiteId | null = null;
  private current: TalkHandle | null = null;
  private replayFn: (() => void) | null = null;
  private leave: (() => void) | null = null;
  private used: Partial<Record<Reaction, number>> = {};
  private lit: string[] = [];

  constructor(private host: TeacherHost) {}

  /* ---- controls ---- */
  reset() { this.queue = []; this.kept = []; this.lastBite = null; }
  /** Drop everything that is going on (leaving the lesson, or jumping in it). */
  stop() {
    this.replayFn = null;
    this.current?.stop();
    this.current = null;
    this.leave?.();
    this.leave = null;
    this.lit = [];
  }
  dispose() { this.stop(); void unloadClips(); }
  pause() { this.current?.pause(); }
  resume() { this.current?.resume(); }
  /** "Say it again". False if there is nothing of his to repeat. */
  replay(): boolean {
    if (!this.replayFn) return false;
    this.replayFn();
    return true;
  }
  /** Get the next line and its notes ready while this one is still going. */
  prepare(seg?: Segment) {
    if (seg?.type !== 'bite' && seg?.type !== 'talk') return;
    const line = parseTalk(seg.type === 'bite' ? BITES[seg.id].teach : TALKS[seg.clip]);
    preloadClips([seg.type === 'bite' ? seg.id : seg.clip]);
    pianoEngine.warm(line.cues.flatMap((c) => c.strikes.flatMap((s) => s.map((n) => noteToMidi(n.note)))));
  }

  /* ---- talking and playing ---- */
  private key(ev: TalkEvent) {
    const { ui, hal } = this.host;
    const on = ev.type === 'on';
    if (ev.kind === 'play') {
      for (const n of ev.notes) {
        ui.KB.setDown(n, on);
        if (on) pianoEngine.playMidi(noteToMidi(n), ev.notes.length > 1 ? CHORD_VOLUME : TEACHER_VOLUME).catch(() => {});
      }
    }
    if (!on) { hal.ledOffMany(ev.notes); return; }
    const [r, g, b] = ev.kind === 'yours' ? LED_RGB.green : LED_RGB.cyan;
    hal.ledSet(ev.notes.map((note) => ({ note, r, g, b })));
  }
  /** Say a line. `done` is only called if the line was not cut off by another. */
  private say(clip: string, line: TalkLine, opts: { go?: () => void; done?: () => void } = {}) {
    const { ui, spare, silent, paused } = this.host;
    this.current?.stop();
    ui.mascotTalking(true);
    const h = playTalk(clip, line, {
      key: (ev) => this.key(ev),
      words: (n) => ui.sayWords(line.words.slice(0, n).join(' '), line.words.slice(n).join(' ')),
      go: opts.go,
    }, spare, { silent: silent() });
    this.current = h;
    if (paused()) h.pause();
    void h.done.then((ran) => {
      if (this.current !== h) return;
      this.current = null;
      ui.mascotTalking(false);
      if (ran) opts.done?.();
    });
  }
  /** Say a line and wait for it. False if the lesson moved elsewhere meanwhile. */
  private sayThrough(clip: string, line: TalkLine): Promise<boolean> {
    return new Promise((resolve) => {
      const finish = (ran: boolean) => {
        this.host.onSkip(null);
        this.leave = null;
        this.replayFn = null;
        resolve(ran);
      };
      const start = () => this.say(clip, line, { done: () => finish(true) });
      this.leave = () => finish(false);
      this.replayFn = start;
      this.host.onSkip(() => this.current?.skip());
      start();
    });
  }
  async talk(id: keyof typeof TALKS): Promise<void> {
    await this.sayThrough(id, parseTalk(TALKS[id]));
  }
  private pick(kind: Reaction): { clip: string; line: TalkLine } {
    const n = this.used[kind] ?? 0;
    this.used[kind] = n + 1;
    const i = n % REACTIONS[kind].length;
    return { clip: `${kind}-${i + 1}`, line: parseTalk(REACTIONS[kind][i]) };
  }
  private react(kind: Reaction): Promise<boolean> {
    const { clip, line } = this.pick(kind);
    return this.sayThrough(clip, line);
  }

  /* ---- one try at a bite ---- */
  private light(t: PracticeTracker, helping: boolean) {
    const { hal } = this.host;
    const now = helping ? t.guide : [];
    const p = t.practice;
    const then = helping && p.kind === 'follow' ? p.notes[t.at + 1] : undefined;
    const soon = then && !now.includes(then) ? [then] : [];
    hal.ledOffMany(this.lit.filter((n) => !now.includes(n) && !soon.includes(n)));
    const [r, g, b] = LED_RGB.green;
    hal.ledSet([
      ...now.map((note) => ({ note, r, g, b })),
      ...soon.map((note) => ({ note, r: r * SOON, g: g * SOON, b: b * SOON })),
    ]);
    this.lit = [...now, ...soon];
  }
  private attempt(b: Bite, again: boolean): Promise<Outcome> {
    const { ui, hal, listen, onSkip, wrongKey, rightKey, paused } = this.host;
    const clip = again ? `${b.id}-again` : b.id;
    const line = parseTalk(again ? b.again : b.teach);
    const t = new PracticeTracker(b.practice);
    let helping = again || b.practice.kind === 'follow';
    let shownAgain = false;   // the idle demonstration, once per try
    let demo = false;         // showing it again while the learner may already play
    let ctl: PracticeCtl | null = null;
    let over = false;
    let relight: ReturnType<typeof setTimeout> | undefined;
    let idle: ReturnType<typeof setTimeout> | undefined;
    preloadClips([`praise-${((this.used.praise ?? 0) % REACTIONS.praise.length) + 1}`]);

    return new Promise<Outcome>((resolve) => {
      const finish = (o: Outcome) => {
        if (over) return;         // a late tap on "Come back later"
        over = true;
        clearTimeout(relight);
        clearTimeout(idle);
        listen(null);
        onSkip(null);
        this.leave = null;
        this.replayFn = null;
        hal.ledOffMany(this.lit);
        this.lit = [];
        // The full row of keys stays up for the praise. Otherwise it goes now: it
        // says "Your turn", and it is the teacher's.
        if (o !== 'got') ui.clearStage();
        resolve(o);
      };
      const showAgain = (first?: Reaction) => {
        demo = true;
        helping = true;
        const show = () => this.say(clip, line, { done: () => { demo = false; this.light(t, helping); waitForKey(); } });
        if (!first) { show(); return; }
        const r = this.pick(first);
        this.say(r.clip, r.line, { done: show });
      };
      const waitForKey = () => {
        clearTimeout(idle);
        if (shownAgain) return;     // after that, all the time in the world
        idle = setTimeout(() => {
          if (paused() || this.current) { waitForKey(); return; }
          shownAgain = true;
          showAgain('waiting');
        }, IDLE_MS);
      };
      const press = (note: string, at: number) => {
        const r = t.press(note, at);
        if (r === 'ignore') return;
        waitForKey();
        if (r === 'miss') {
          wrongKey(note);
          if (t.stuck) { finish('stuck'); return; }
          if (t.needsHint) {
            helping = true;
            const h = this.pick('hint');
            this.say(h.clip, h.line);
            this.light(t, helping);   // last: whatever he was showing goes out first
          }
          return;
        }
        rightKey();
        if (demo) { demo = false; this.current?.stop(); this.current = null; ui.mascotTalking(false); }
        ctl?.at(t.at);
        hal.ledOffMany(this.lit);
        this.lit = [];
        clearTimeout(relight);
        if (r === 'done') { finish('got'); return; }
        relight = setTimeout(() => this.light(t, helping), RELIGHT_MS);
      };
      const open = () => {
        if (ctl) return;
        ctl = ui.showPractice(t.chips, () => finish('later'));
        onSkip(() => finish('skipped'));
        this.replayFn = () => showAgain();
        listen(press);
        this.light(t, helping);
        waitForKey();
      };
      const teach = () => this.say(clip, line, { go: open });
      this.leave = () => finish('left');
      this.replayFn = teach;
      teach();
      // Skipping the talk goes to the keys; skipping the keys goes to the next bite.
      onSkip(() => this.current?.skip());
    });
  }

  /* ---- segments ---- */
  async bite(id: BiteId): Promise<void> {
    this.lastBite = id;
    let o = await this.attempt(BITES[id], false);
    if (o === 'stuck') {
      if (!(await this.react('slower'))) return;
      o = await this.attempt(BITES[id], true);
    }
    await this.after(o, id, 0);
  }
  /** Quick fingers can be done before he is: do not cut him off mid-word. False = lesson left. */
  private lastWords(): Promise<boolean> {
    const h = this.current;
    if (!h) return Promise.resolve(true);
    return new Promise((resolve) => {
      let over = false;
      const end = (ok: boolean) => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        this.leave = null;
        resolve(ok);
      };
      const timer = setTimeout(() => end(true), LAST_WORDS_MS);
      this.leave = () => end(false);
      void h.done.then(() => end(true));
    });
  }
  /** Say how a try went, and remember it if it did not work out. False = lesson left. */
  private async after(o: Outcome, id: BiteId, revisits: number): Promise<boolean> {
    if (o === 'left') return false;
    if (o === 'got') {
      this.host.ui.mood('cheer', 1200);
      if (!(await this.lastWords())) return false;
      if (!(await this.react(revisits ? 'gotIt' : 'praise'))) return false;
    } else if (o !== 'skipped') {
      this.queue.push({ id, revisits });
      if (!(await this.react('later'))) return false;
    }
    this.host.ui.clearStage();
    return true;
  }
  /**
   * Second looks. Each bite left behind gets one at the end of a part, and one more
   * at the very end. "Later" also has to be later: not the bite only just left.
   */
  async comeBack(last: boolean): Promise<void> {
    const due = this.queue.filter((q) => q.id !== this.lastBite && (last || !q.revisits));
    for (const q of due) {
      this.queue = this.queue.filter((x) => x !== q);
      if (!(await this.react('back'))) return;
      const o = await this.attempt(BITES[q.id], true);
      const shaky = o === 'stuck' || o === 'later';
      if (!(last && shaky ? await this.keep(q.id) : await this.after(o, q.id, q.revisits + 1))) return;
    }
    if (!last) return;
    for (const q of this.queue.splice(0)) if (!(await this.keep(q.id))) return;
  }
  /** Out of chances for today: let the learner through, and suggest it for next time. */
  private keep(id: BiteId): Promise<boolean> {
    this.kept.push(BITES[id].name);
    this.host.ui.clearStage();
    return this.react('keep');
  }
}
