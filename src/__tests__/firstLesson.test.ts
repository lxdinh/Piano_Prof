// The first lesson as written: the script, the recordings and the practice rules.
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { BITES, Bite, FIRST_LESSON, allLines } from '../lesson1/firstLesson';
import { ALL_LED_NOTES } from '../lesson1/data';
import { PracticeTracker } from '../lesson1/practice';
import { parseTalk, playedOutMs, schedule } from '../lesson1/talk';

const root = join(__dirname, '..', '..');
const map = readFileSync(join(root, 'src/audio/voiceMap.ts'), 'utf8');
const recorded = (id: string) => {
  const m = new RegExp(`^ {2}'?${id}'?: \\{ src: require\\('\\.\\./\\.\\./([^']+)'\\), ms: (\\d+), words: \\[([^\\]]*)\\]`, 'm').exec(map);
  return m && { file: m[1], ms: Number(m[2]), words: m[3].split(',').map(Number) };
};
const lines = Object.entries(allLines()).map(([id, markup]) => ({ id, line: parseTalk(markup) }));
const bites = Object.values(BITES) as Bite[];

describe('marked-up lines', () => {
  it('shows the words without the marks', () => {
    const l = parseTalk('[warmly] Thumb plays {C4}C, next {D4+F4}D. {go}Now you.');
    expect(l.text).toBe('Thumb plays C, next D. Now you.');
    expect(l.cues.map((c) => [c.word, c.strikes.map((s) => s.map((n) => n.note))])).toEqual([[2, [['C4']]], [4, [['D4', 'F4']]]]);
    expect(l.goWord).toBe(5);
  });
  it('refuses a note that does not exist', () => {
    expect(() => parseTalk('{H4}Hello')).toThrow('Bad note');
  });
  it('strikes a note exactly on its word, and lifts it before the same key is struck again', () => {
    const l = parseTalk('{E4}E, {E4}E.');
    const ev = schedule(l, { ms: 1000, words: [100, 600] });
    expect(ev.map((e) => [e.at, e.type])).toEqual([[100, 'on'], [560, 'off'], [600, 'on'], [968, 'off']]);
  });
});

describe('the recordings', () => {
  it.each(lines.map((l) => [l.id, l.line] as const))('%s is recorded, word for word', (id, line) => {
    const v = recorded(id);
    if (!v) throw new Error(`${id} has no recording`);
    expect(existsSync(join(root, v.file))).toBe(true);
    expect(v.words).toHaveLength(line.words.length);
    expect(v.words.every((t, i) => t < v.ms && (i === 0 || t > v.words[i - 1]))).toBe(true);
    // The hands finish about when the voice does: nobody waits for either.
    expect(playedOutMs(schedule(line, v), v)).toBeLessThan(v.ms + 600);
    // A run may not trip over the next mark.
    line.cues.forEach((c, i) => {
      const next = line.cues[i + 1];
      if (!next) return;
      const run = c.strikes.reduce((s, x) => s + x[0].beats * c.beatMs, 0);
      if (c.strikes.length > 1) expect(v.words[c.word] + run).toBeLessThanOrEqual(v.words[next.word]);
    });
  });
  it('only asks for keys that have a light', () => {
    for (const { line } of lines) for (const c of line.cues) for (const s of c.strikes) for (const n of s) expect(ALL_LED_NOTES).toContain(n.note);
  });
  it('keeps every bite short: the learner is playing within 20 seconds', () => {
    for (const b of bites) expect(recorded(b.id)!.ms).toBeLessThan(20000);
  });
});

describe('every bite', () => {
  const used = FIRST_LESSON.steps.flatMap((s) => s.segments).flatMap((s) => (s.type === 'bite' ? [s.id] : []));
  it('is taught once, and always hands over to the learner', () => {
    expect([...used].sort()).toEqual(Object.keys(BITES).sort());
    for (const b of bites) for (const m of [b.teach, b.again]) expect(m).toContain('{go}');
  });
  it('plays the whole exercise for the learner before asking for it', () => {
    for (const b of bites) {
      if (b.practice.kind !== 'follow' || b.id === 'odeAll') continue;
      const heard = parseTalk(b.again).cues.flatMap((c) => c.strikes.map((s) => s[0].note)).join(' ');
      if (b.id !== 'middleC') expect(heard).toBe(b.practice.notes.join(' '));
    }
  });
  it('can be completed by pressing what is lit', () => {
    for (const b of bites) {
      const t = new PracticeTracker(b.practice);
      let at = 0;
      while (!t.finished) expect(['hit', 'done']).toContain(t.press(t.guide[0], (at += 1000)));
      expect(t.misses).toBe(0);
    }
  });
});

describe('judging a practice', () => {
  const run = (notes: string) => new PracticeTracker({ kind: 'follow', notes: notes.split(' ') });

  it('accepts any C, but not the same one twice', () => {
    const t = new PracticeTracker(BITES.allC.practice);
    expect(t.press('C2', 0)).toBe('hit');
    expect(t.press('C2', 1000)).toBe('ignore');
    expect(t.press('D3', 2000)).toBe('miss');
    expect(t.press('C6', 3000)).toBe('hit');
    expect(t.press('C7', 4000)).toBe('done');
  });
  it('accepts a pair of black keys anywhere, but not the same one in two places', () => {
    const t = new PracticeTracker(BITES.twos.practice);
    expect(t.press('D#3', 0)).toBe('hit');
    expect(t.press('D#5', 1000)).toBe('miss');
    expect(t.press('C#3', 2000)).toBe('done');
  });
  it('does not count a brushed neighbour, before or after the right key', () => {
    const t = run('C4 D4');
    expect(t.press('C4', 1000)).toBe('hit');
    expect(t.press('B3', 1050)).toBe('ignore');
    expect(t.press('E4', 2000)).toBe('miss');
    expect(t.press('D4', 2060)).toBe('done');
    expect(t.misses).toBe(0);
  });
  it('counts a fistful of keys as one mistake', () => {
    const t = run('C4 D4');
    ['F4', 'G4', 'A4', 'B4'].forEach((n, i) => t.press(n, 1000 + i * 40));
    expect(t.misses).toBe(1);
  });
  it('hints on the second miss and gives up on the fourth', () => {
    const t = run('C4 D4 E4');
    t.press('F4', 1000); expect([t.needsHint, t.stuck]).toEqual([false, false]);
    t.press('F4', 2000); expect([t.needsHint, t.stuck]).toEqual([true, false]);
    t.press('F4', 3000); expect([t.needsHint, t.stuck]).toEqual([false, false]);
    t.press('F4', 4000); expect(t.stuck).toBe(true);
  });
  it('allows more slips in a longer piece', () => {
    const t = new PracticeTracker(BITES.odeAll.practice);
    let at = 0;
    for (const n of BITES.odeAll.practice.kind === 'follow' ? BITES.odeAll.practice.notes.slice(0, 6) : []) {
      t.press('C#6', (at += 1000)); t.press(n, (at += 1000));
    }
    expect([t.misses, t.stuck]).toEqual([6, false]);
  });
});
