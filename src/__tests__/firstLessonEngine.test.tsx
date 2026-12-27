// The first lesson running in the real engine, with different kinds of learner.
//
// The recordings are replaced by a clock that lasts exactly as long as each one,
// so what is tested is the real timing: which keys go down while which words are
// being said, when the learner may play, and what happens when it goes wrong.
import { BITES, BiteId, FIRST_LESSON, Practice } from '../lesson1/firstLesson';
import { EngineUI, LessonEngine } from '../lesson1/engine';
import { HwFacade, SimulatorPiano } from '../lesson1/hal';
import { noteToMidi, midiToNote } from '../lesson1/data';
import * as pianoEngine from '../audio/pianoEngine';

const mockSaying: { id: string; over: boolean }[] = [];
jest.mock('../audio/voiceClips', () => {
  const { VOICE } = jest.requireActual('../audio/voiceMap');
  return {
    clipTiming: (id: string) => (VOICE[id] ? { ms: VOICE[id].ms, words: VOICE[id].words } : null),
    preloadClips: jest.fn(), unloadClips: jest.fn(async () => {}),
    playClip: (id: string) => {
      const rec = { id, over: false };
      mockSaying.push(rec);
      let base = 0; let at: number | null = Date.now();
      let settle!: (ok: boolean) => void;
      const ended = new Promise<boolean>((r) => { settle = r; });
      const position = () => base + (at === null ? 0 : Date.now() - at);
      const timer = setInterval(() => { if (!rec.over && position() >= VOICE[id].ms) { rec.over = true; clearInterval(timer); settle(true); } }, 10);
      return {
        position, ended,
        pause: () => { base = position(); at = null; },
        resume: () => { at = Date.now(); },
        stop: () => { rec.over = true; clearInterval(timer); settle(true); },
      };
    },
  };
});
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(), getAvailableVoicesAsync: jest.fn(async () => []) }));
jest.mock('../audio/pianoEngine', () => ({ playMidi: jest.fn(async () => {}), warm: jest.fn(), stopAll: jest.fn(async () => {}) }));
jest.mock('../feedback/haptics', () => ({ tap: jest.fn(), success: jest.fn(), error: jest.fn(), star: jest.fn() }));

interface World {
  engine: LessonEngine; hw: HwFacade; ui: EngineUI;
  /** The practice on screen, or null while the teacher is alone. */
  practice: { chips: string[]; at: number; later: () => void } | null;
  at: { step: number; seg: number };
  done: { xp: number; shaky: string[] } | null;
  downs: Set<string>;
  said: string;
  /** What the learner sees lit in green, brightest first. */
  green(): string[];
}

function world(): World {
  const hw = new HwFacade();
  const w = { hw, practice: null, done: null, at: { step: 0, seg: 0 }, downs: new Set<string>(), said: '' } as unknown as World;
  const ui = {
    KB: { setDown: (n: string, on: boolean) => { if (on) w.downs.add(n); else w.downs.delete(n); }, clearDowns: () => w.downs.clear() },
    progress: (step: number, seg: number) => { w.at = { step, seg }; },
    mood: jest.fn(), mascotTalking: jest.fn(), mascotAppear: jest.fn(),
    typeText: jest.fn(async () => {}), typeTextInstant: jest.fn(),
    sayWords: (said: string) => { w.said = said; },
    setPaused: jest.fn(), setTypePaused: jest.fn(),
    clearStage: () => { w.practice = null; }, clearStageSoon: () => { w.practice = null; },
    showTicks: jest.fn(), showQuiz: jest.fn(), showNext: jest.fn(), showFollow: jest.fn(), showSong: jest.fn(),
    showPractice: (chips: string[], later: () => void) => {
      const p = { chips, at: 0, later };
      w.practice = p;
      return { at: (n: number) => { p.at = n; } };
    },
    awardXP: jest.fn(), wrongAnswer: jest.fn(), hideComplete: jest.fn(), prefLyrics: () => false,
    completeScreen: (xp: number, shaky: string[]) => { w.done = { xp, shaky: [...shaky] }; },
  } as unknown as EngineUI;
  w.ui = ui;
  w.engine = new LessonEngine(FIRST_LESSON, hw, ui, 'test_first');
  w.green = () => [...hw.backend.leds.snapshotRgb()]
    .filter(([, [r, g, b]]) => g > r && g > b * 3 && g > 60).sort((a, b) => b[1][1] - a[1][1]).map(([m]) => midiToNote(m));
  return w;
}

const pass = async (ms: number) => { await jest.advanceTimersByTimeAsync(ms); };
const press = async (w: World, note: string) => {
  const sim = w.hw.backend as SimulatorPiano;
  sim.keyDown(noteToMidi(note)); await pass(120); sim.keyUp(noteToMidi(note));
};
const talking = () => mockSaying.length > 0 && !mockSaying[mockSaying.length - 1].over;
const heard = () => mockSaying.map((s) => s.id);
const teacherNotes = () => (pianoEngine.playMidi as jest.Mock).mock.calls.length;
/** The bite on the go, from the last teaching line that was started. */
const biteNow = (): BiteId | null => {
  for (let i = mockSaying.length - 1; i >= 0; i--) {
    const id = mockSaying[i].id.replace(/-again$/, '');
    if (id in BITES) return id as BiteId;
  }
  return null;
};
const rightKeys = (id: BiteId, at: number): string => {
  const p: Practice = BITES[id].practice;
  return p.kind === 'follow' ? p.notes[at] : p.different === 'key' ? ['C3', 'C4', 'C5'][at] : p.show[at];
};

type Learner = (id: BiteId, second: boolean) => 'plays' | 'fails' | 'later';
/** Play the lesson to the end; every practice is answered as the learner would. */
async function play(w: World, learner: Learner, budgetMs = 25 * 60_000) {
  const t0 = Date.now();
  w.engine.start(0);
  while (!w.done && Date.now() - t0 < budgetMs) {
    await pass(400);
    const p = w.practice;
    const id = biteNow();
    if (!p || !id || p.at >= p.chips.length) continue;
    const second = mockSaying.some((s) => s.id === `${id}-again`);
    const how = learner(id, second);
    if (how === 'later') { p.later(); w.practice = null; } else await press(w, how === 'plays' ? rightKeys(id, p.at) : 'A#6');
  }
  if (!w.done) throw new Error(`Stuck at ${JSON.stringify(w.at)} after ${heard().slice(-5).join(', ')}`);
  return { ms: Date.now() - t0, ...w.done };
}

beforeEach(() => { jest.useFakeTimers(); mockSaying.length = 0; (pianoEngine.playMidi as jest.Mock).mockClear(); });
afterEach(() => { jest.useRealTimers(); });

describe('the first lesson, played through', () => {
  it('a learner who gets it: every bite once, full marks, about ten minutes at most', async () => {
    const w = world();
    const r = await play(w, () => 'plays');
    expect(r.xp).toBe(30);
    expect(r.shaky).toEqual([]);
    expect(r.ms).toBeLessThan(10 * 60_000);
    const teaching = heard().filter((id) => id in BITES);
    expect(teaching).toEqual(Object.keys(BITES));
    expect(heard().some((id) => /again|hint|later|slower|back/.test(id))).toBe(false);
    expect(w.downs.size).toBe(0);
  });

  it('one who struggles with a bite: shown slower, left, and picked up later', async () => {
    const w = world();
    const r = await play(w, (id) => (id === 'threeUp' && !heard().includes('back-1') ? 'fails' : 'plays'));
    expect(r.shaky).toEqual([]);
    const h = heard();
    // slower at once, then later — with the bites in between carrying on
    const order = ['threeUp', 'hint-1', 'slower-1', 'threeUp-again', 'later-1', 'fiveUp', 'upAndDown', 'back-1', 'gotIt-1', 'tuck'];
    const at = order.map((id) => h.indexOf(id));
    expect(at.every((x, i) => x >= 0 && (i === 0 || x > at[i - 1]))).toBe(true);
  });

  it('one who never gets a bite: two more chances, then let through with a tip', async () => {
    const w = world();
    const r = await play(w, (id) => (id === 'findF' || id === 'tuck' ? 'fails' : 'plays'));
    expect(r.xp).toBe(30);
    expect(r.shaky).toEqual(['Telling C and F apart', 'The thumb tuck']);
    // findF is the last bite of its part, so its first second look waits a part
    expect(heard().filter((id) => id === 'findF-again')).toHaveLength(3);
    expect(heard().filter((id) => id === 'tuck-again')).toHaveLength(3);
  });

  it('one who gets nothing right still reaches the end', async () => {
    const w = world();
    const r = await play(w, () => 'fails', 60 * 60_000);
    expect(r.shaky).toHaveLength(Object.keys(BITES).length);
  });

  it('"Come back later" moves on at once and comes back later', async () => {
    const w = world();
    const r = await play(w, (id, second) => (id === 'twos' && !second ? 'later' : 'plays'));
    expect(r.shaky).toEqual([]);
    expect(heard().slice(0, 6)).toEqual(['welcome', 'twos', 'later-1', 'middleC', 'praise-1', 'back-1']);
  });
});

describe('talking and playing at the same time', () => {
  it('plays every note while the voice is speaking, never after it has stopped', async () => {
    const w = world();
    const during: boolean[] = [];
    (pianoEngine.playMidi as jest.Mock).mockImplementation(async () => { during.push(talking()); });
    w.engine.start(0);
    await pass(16000 + 15000);
    expect(during.length).toBeGreaterThan(12);
    expect(during.every(Boolean)).toBe(true);
    w.engine.stop();
    (pianoEngine.playMidi as jest.Mock).mockImplementation(async () => {});
  });

  it('shows the word, sounds the note and lights the key together', async () => {
    const w = world();
    w.engine.gotoStep(2);
    while (!w.downs.has('D4')) await pass(20);
    expect(w.said.endsWith('next') || w.said.endsWith('Thumb plays C,')).toBe(true);
    await pass(130);
    const [r, g, b] = w.hw.backend.leds.snapshotRgb().get(noteToMidi('D4'))!;
    expect(b).toBeGreaterThan(g); expect(b).toBeGreaterThan(r); // the teacher's blue
    w.engine.stop();
  });

  it('ignores the learner while he teaches, and listens from "Now you"', async () => {
    const w = world();
    w.engine.gotoStep(2);
    await pass(2000);
    await press(w, 'C4');
    expect(w.practice).toBeNull();
    while (!w.practice) await pass(50);
    expect(talking()).toBe(true);           // he is still finishing his sentence …
    expect(w.practice!.at).toBe(0);
    await pass(200);
    expect(w.green()[0]).toBe('C4');
    await press(w, 'C4');
    expect(w.practice!.at).toBe(1);         // … and the learner may already play
    w.engine.stop();
  });

  it('pause freezes the voice and the hands, and carry on picks up on the same word', async () => {
    const w = world();
    w.engine.gotoStep(2);
    await pass(5000);
    w.engine.pauseToggle();
    const words = w.said; const notes = teacherNotes();
    await pass(60_000);
    expect(w.said).toBe(words);
    expect(teacherNotes()).toBe(notes);
    w.engine.pauseToggle();
    await pass(4000);
    expect(w.said.length).toBeGreaterThan(words.length);
    expect(teacherNotes()).toBeGreaterThan(notes);
    w.engine.stop();
  });

  it('skip goes from the talk to the keys, and from the keys to the next bite', async () => {
    const w = world();
    w.engine.gotoStep(2);
    await pass(1000);
    w.engine.skip();
    await pass(50);
    expect(w.practice?.chips).toEqual(['C', 'D', 'E']);
    w.engine.skip();
    await pass(100);
    expect(biteNow()).toBe('fiveUp');
    w.engine.stop();
  });

  it('does not cut the teacher off mid-word when the learner is quick', async () => {
    const w = world();
    w.engine.gotoStep(2);
    while (!w.practice) await pass(20);
    for (const n of ['C4', 'D4', 'E4']) await press(w, n);
    await pass(500);
    expect(heard()).toEqual(['threeUp']);
    expect(talking()).toBe(true);
    await pass(700);
    expect(heard()).toEqual(['threeUp', 'praise-1']);
    w.engine.stop();
    await pass(5000);
    expect(heard()).toHaveLength(2);
  });

  it('says "Your turn" only when it is, and a late tap on "Come back later" does nothing', async () => {
    const w = world();
    w.engine.gotoStep(2);
    while (!w.practice) await pass(50);
    const first = w.practice!;
    for (let i = 0; i < 4; i++) { await press(w, 'A#6'); await pass(500); }
    while (!heard().includes('threeUp-again')) { expect(w.practice).toBeNull(); await pass(100); }
    expect(w.practice).toBeNull();
    first.later();
    while (!w.practice) await pass(50);
    for (const n of ['C4', 'D4', 'E4']) { await press(w, n); await pass(300); }
    const second = w.practice;                // still up, all green, during the praise
    expect(second?.at).toBe(3);
    second!.later();
    await pass(6000);
    expect(biteNow()).toBe('fiveUp');
    expect(heard().some((id) => id.startsWith('later'))).toBe(false);
    w.engine.stop();
  });

  it('"Say it again" repeats the line without losing the learner\'s place', async () => {
    const w = world();
    w.engine.gotoStep(2);
    while (!w.practice) await pass(100);
    await press(w, 'C4');
    await pass(3000);
    w.engine.replayLine();
    await pass(4000);
    expect(heard().filter((id) => id === 'threeUp')).toHaveLength(2);
    await press(w, 'D4');
    expect(w.practice!.at).toBe(2);
    expect(talking()).toBe(false);          // the learner plays, the teacher makes room
    w.engine.stop();
  });

  it('keeps the green light on when a hint cuts into the teacher showing that same key', async () => {
    const w = world();
    w.engine.gotoStep(2);
    while (!w.practice) await pass(100);
    await pass(3000);
    w.engine.replayLine();
    while (!w.downs.has('C4')) await pass(20);
    await press(w, 'A#6'); await pass(240);      // both while he is still on the C
    expect(w.downs.has('C4')).toBe(true);
    await press(w, 'A#6'); await pass(600);
    expect(heard()).toContain('hint-1');
    expect(w.green()[0]).toBe('C4');
    w.engine.stop();
  });

  it('shows it once more to a learner who sits still, then waits without nagging', async () => {
    const w = world();
    w.engine.gotoStep(2);
    await pass(5 * 60_000);
    expect(heard()).toEqual(['threeUp', 'waiting-1', 'threeUp']);
    expect(w.practice).not.toBeNull();
    expect(w.green()[0]).toBe('C4');
    w.engine.stop();
  });

  it('leaving in the middle leaves silence and a dark strip', async () => {
    const w = world();
    w.engine.gotoStep(2);
    await pass(5600);
    w.engine.stop();
    const notes = teacherNotes(); const lines = heard().length;
    await pass(60_000);
    expect(teacherNotes()).toBe(notes);
    expect(heard()).toHaveLength(lines);
    expect(w.hw.backend.leds.snapshotRgb().size).toBe(0);
    expect(w.downs.size).toBe(0);
  });

  it('jumping to another part drops the bite that was going on', async () => {
    const w = world();
    w.engine.gotoStep(2);
    while (!w.practice) await pass(100);
    w.engine.gotoStep(3);
    await pass(3000);
    expect(heard()).toEqual(['threeUp', 'tuck']);
    w.engine.stop();
  });
});
