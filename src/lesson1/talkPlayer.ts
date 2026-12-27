// Piano Professor — plays one teacher line: voice, keys and lights together.
//
// One clock drives everything. The recording's own position decides which words
// are on screen and which keys go down, so the three cannot drift apart, and
// pausing the voice pauses the hands with it.
import { clipTiming, playClip, VoiceClip } from '../audio/voiceClips';
import { TalkEvent, TalkLine, estimateTiming, playedOutMs, schedule } from './talk';

export interface TalkHooks {
  /** A teacher's key goes down or comes up. */
  key(ev: TalkEvent): void;
  /** How many words have been said so far. */
  words(count: number): void;
  /** The learner may start playing. Fires once, `done` at the latest. */
  go?(): void;
}

export interface TalkHandle {
  /** Settles when the line is over: true if it ran its course or was skipped. */
  done: Promise<boolean>;
  pause(): void;
  resume(): void;
  /** Straight to the end of the line, as if it had been said. */
  skip(): void;
  /** Drop the line: nothing more happens. */
  stop(): void;
}

/** How to say a line that has no recording. */
export interface SpareVoice {
  speak(text: string): Promise<void>;
  cancel(): void;
  estimate(text: string): number;
}

const TICK_MS = 20;
/** A key is struck this much early: the piano sound needs a moment to start. */
const LEAD_MS = 30;

function spareClip(line: TalkLine, voice: SpareVoice): VoiceClip {
  let base = 0;
  let at: number | null = Date.now();
  const position = () => base + (at === null ? 0 : Date.now() - at);
  let settle!: (ok: boolean) => void;
  const ended = new Promise<boolean>((r) => { settle = r; });
  void voice.speak(line.text).then(() => settle(true));
  return {
    position,
    ended,
    // The device's voice cannot stop mid-word and pick up again, so after a
    // pause the rest of the line is shown and played without being spoken.
    pause() { base = position(); at = null; voice.cancel(); },
    resume() { at = Date.now(); },
    stop() { voice.cancel(); settle(true); },
  };
}

export function playTalk(
  clipId: string, line: TalkLine, hooks: TalkHooks, spare: SpareVoice, opts: { silent?: boolean } = {},
): TalkHandle {
  const recorded = clipTiming(clipId);
  let timing = recorded ?? estimateTiming(line, spare.estimate(line.text));
  let clip = recorded ? playClip(clipId, opts.silent ? 0 : 1) : spareClip(line, spare);
  let events = schedule(line, timing);
  let next = 0;
  let shown = -1;
  let went = false;
  let voiceOver = false;
  let finished = false;
  const down = new Set<TalkEvent>();
  let resolve!: (ran: boolean) => void;
  const done = new Promise<boolean>((r) => { resolve = r; });

  const go = () => { if (!went) { went = true; hooks.go?.(); } };
  const finish = (ran: boolean) => {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    // Whatever is still held comes up; nothing may be left ringing or lit.
    down.forEach((ev) => hooks.key({ ...ev, type: 'off' }));
    down.clear();
    if (ran) { hooks.words(line.words.length); go(); }
    resolve(ran);
  };
  const tick = () => {
    if (finished) return;
    const ms = clip.position();
    while (next < events.length && events[next].at <= ms + LEAD_MS) {
      const ev = events[next++];
      if (ev.type === 'on') down.add(ev);
      else for (const d of down) if (d.notes === ev.notes) { down.delete(d); break; }
      hooks.key(ev);
    }
    let n = Math.max(0, shown);
    while (n < line.words.length && timing.words[n] <= ms) n++;
    if (voiceOver) n = line.words.length;
    if (n !== shown) { shown = n; hooks.words(n); }
    // Never hand over while the teacher's own hands are still on the keys.
    if (line.goWord < line.words.length && ms >= timing.words[line.goWord] && next >= events.length) go();
    if (voiceOver && next >= events.length && ms >= playedOutMs(events, timing) - LEAD_MS) finish(true);
  };
  const timer = setInterval(tick, TICK_MS);

  const listen = (c: VoiceClip) => c.ended.then((ok) => {
    if (finished || c !== clip) return;
    if (!ok && next === 0) {
      // The recording would not play: say it with the device's voice instead.
      timing = estimateTiming(line, spare.estimate(line.text));
      events = schedule(line, timing);
      clip = spareClip(line, spare);
      void listen(clip);
      return;
    }
    voiceOver = true;
    tick();
  });
  void listen(clip);

  return {
    done,
    pause() { if (!finished) clip.pause(); },
    resume() { if (!finished) clip.resume(); },
    skip() { clip.stop(); finish(true); },
    stop() { clip.stop(); finish(false); },
  };
}
