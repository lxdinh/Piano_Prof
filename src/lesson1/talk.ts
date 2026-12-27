// Piano Professor — "talk and play": one teacher line with the piano woven in.
//
// The teacher never stops talking to play, and never stops playing to talk. So a
// line is written once, with the notes marked at the word they land on:
//
//   'Thumb plays {C4}C, next finger {D4}D. {go}Now you.'
//
//   {C4}                the key sounds and glows as the next word begins
//   {C4+E4+G4}          together, as a chord
//   {C4,D4,E4/480}      one after another, 480 ms apart, while the words go on
//   {E4*1.5,D4*.5/460}  the same with rhythm: this many beats each
//   {~C4+D4}            glow only, no sound, until the next mark
//   {=E4}               glow in the learner's green instead of the teacher's blue
//   {go}                the learner may start from here
//   [warmly]            a note to the voice actor; never shown or spoken
//
// What the learner reads is the same line without the marks.

export type CueKind = 'play' | 'glow' | 'yours';
export interface CueNote { note: string; beats: number }
export interface Cue {
  /** Index of the word this lands on (0 = first word). */
  word: number;
  kind: CueKind;
  /** Each entry is struck together; entries follow one another. */
  strikes: CueNote[][];
  /** Time between strikes, for one beat. */
  beatMs: number;
}
export interface TalkLine {
  /** What the learner reads. */
  text: string;
  words: string[];
  cues: Cue[];
  /** Word from which the learner may start playing; words.length = after the line. */
  goWord: number;
}

const DEFAULT_BEAT_MS = 480;

function parseCue(body: string, word: number): Cue {
  const kind: CueKind = body[0] === '~' ? 'glow' : body[0] === '=' ? 'yours' : 'play';
  const [list, beat] = (kind === 'play' ? body : body.slice(1)).split('/');
  const strikes = list.split(',').map((chord) => chord.split('+').map((n) => {
    const m = /^([A-G]#?\d)(?:\*([\d.]+))?$/.exec(n.trim());
    if (!m) throw new Error(`Bad note "${n}" in {${body}}`);
    return { note: m[1], beats: m[2] ? Number(m[2]) : 1 };
  }));
  return { word, kind, strikes, beatMs: beat ? Number(beat) : DEFAULT_BEAT_MS };
}

/** Turn a marked-up line into the words to show and the notes to play. */
export function parseTalk(markup: string): TalkLine {
  const words: string[] = [];
  const cues: Cue[] = [];
  let goWord = -1;
  // A mark sits right against the word it belongs to, so split on spaces first.
  const spaced = markup.replace(/\[[^\]]*\]/g, ' ').replace(/\{([^}]*)\}/g, (_m, b: string) => ` {${b.replace(/\s+/g, '')}} `);
  for (const token of spaced.split(/\s+/).filter(Boolean)) {
    if (token[0] !== '{') { words.push(token); continue; }
    const body = token.slice(1, -1);
    if (body === 'go') goWord = words.length;
    else cues.push(parseCue(body, words.length));
  }
  return { text: words.join(' '), words, cues, goWord: goWord < 0 ? words.length : goWord };
}

/** Where each word starts, in ms, and how long the whole line lasts. */
export interface LineTiming { ms: number; words: number[] }

/** A timing for the phone's own voice, which cannot tell us where its words fall. */
export function estimateTiming(line: TalkLine, ms: number): LineTiming {
  const total = Math.max(1, line.text.length);
  let at = 0;
  const words = line.words.map((w) => { const t = Math.round((at / total) * ms); at += w.length + 1; return t; });
  return { ms, words };
}

export interface TalkEvent {
  at: number;
  type: 'on' | 'off';
  kind: CueKind;
  notes: string[];
}

/** Longest a teacher's note keeps ringing on screen when nothing follows it. */
const MAX_HOLD_MS = 900;

/** Lay a line's notes out in time: what goes down and comes up, and when. */
export function schedule(line: TalkLine, timing: LineTiming): TalkEvent[] {
  const wordAt = (i: number) => (i < timing.words.length ? timing.words[i] : timing.ms);
  const out: TalkEvent[] = [];
  line.cues.forEach((cue, i) => {
    let at = wordAt(cue.word);
    const next = line.cues[i + 1] ? wordAt(line.cues[i + 1].word) : timing.ms;
    for (const strike of cue.strikes) {
      const notes = strike.map((s) => s.note);
      const len = cue.beatMs * strike[0].beats;
      // A run keeps its own time; a lone note rings until the next one is due.
      const hold = cue.kind !== 'play' ? Math.max(300, next - at)
        : cue.strikes.length > 1 ? len * 0.92
          : Math.max(220, Math.min(MAX_HOLD_MS, (next - at) * 0.92));
      out.push({ at, type: 'on', kind: cue.kind, notes }, { at: Math.round(at + hold), type: 'off', kind: cue.kind, notes });
      at += len;
    }
  });
  // Lift before pressing, so a repeated key is heard and seen twice.
  return out.sort((a, b) => a.at - b.at || (a.type === b.type ? 0 : a.type === 'off' ? -1 : 1));
}

/** When the last note of a line has finished, which may be after the last word. */
export function playedOutMs(events: TalkEvent[], timing: LineTiming): number {
  return events.reduce((m, e) => Math.max(m, e.at), timing.ms);
}
