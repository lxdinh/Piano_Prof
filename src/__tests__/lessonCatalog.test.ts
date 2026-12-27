// What a card opens must be what the card says.
import { SHELVES, SONGS } from '../data/content';
import { courseForSong, hasLesson, lessonFor, scoreForSong } from '../data/lessonCatalog';
import { builtinSong } from '../data/builtinSongs';
import { analyzeSong } from '../omr/analyzeSong';
import { deriveShelves, itemOrder } from '../data/progress';

const items = SHELVES.flatMap((s) => s.items);
const ready = items.filter((i) => hasLesson(i.id));

describe('Learn-tab lessons', () => {
  it('gives every ready card its own lesson, not one shared by all', () => {
    const texts = ready.map((i) => JSON.stringify(lessonFor(i.id)));
    expect(new Set(texts).size).toBe(ready.length);
    expect(ready.length).toBeGreaterThanOrEqual(6);
  });

  it.each(ready.map((i) => [i.title, i.id]))('%s ends once, on the finish screen, and pays XP', (_t, id) => {
    const all = lessonFor(id)!.steps.flatMap((s) => s.segments);
    expect(all[all.length - 1].type).toBe('lessonCompleteScreen');
    expect(all.filter((s) => s.type === 'lessonCompleteScreen')).toHaveLength(1);
    const xp = all.reduce((n, s) => n + (s.type === 'awardXP' ? s.amount : 0), 0);
    expect(xp).toBeGreaterThan(0);
  });

  it('never says "Lesson 1 complete" at the end of a part', () => {
    for (const i of ready) expect(JSON.stringify(lessonFor(i.id))).not.toContain('Lesson 1 complete');
  });

  it('teaches what the title promises', () => {
    expect(itemOrder()[0].id).toBe('k2'); // the recorded first lesson
    expect(JSON.stringify(lessonFor('k2'))).toContain('middleC');
    expect(JSON.stringify(lessonFor('k2'))).toContain('odeAll');
    // First 3 Notes asks for C, D and E and nothing else
    const asked = new Set(lessonFor('k1')!.steps.flatMap((s) => s.segments).flatMap((s) =>
      s.type === 'waitPressCount' ? [s.note] : s.type === 'waitPressOrdered' ? s.notes : []));
    expect([...asked].sort()).toEqual(['C4', 'D4', 'E4']);
    expect(JSON.stringify(lessonFor('e1'))).toContain('Chord A minor');
    expect(JSON.stringify(lessonFor('e2'))).toContain('left hand');
    expect(JSON.stringify(lessonFor('k4'))).toContain('soft');
    expect(JSON.stringify(lessonFor('k3'))).toContain('Twinkle Twinkle');
  });

  it('marks cards without a lesson as coming soon, even paid ones', () => {
    const shown = deriveShelves({}).flatMap((s) => s.items);
    for (const i of shown) if (!hasLesson(i.id)) expect(i.derivedState).toBe('soon');
    expect(itemOrder().every((i) => hasLesson(i.id))).toBe(true);
  });
});

describe('songs that ship with the app', () => {
  it('Twinkle Twinkle: the tune everyone knows, in C, with C, F and G', () => {
    const s = builtinSong('twinkle');
    const rh = s.score.events.filter((e) => e.staff === 1).map((e) => e.note.replace(/\d/, ''));
    expect(rh.slice(0, 14).join(' ')).toBe('C C G G A A G F F E E D D C');
    expect(s.score.measureCount).toBe(24);
    const a = analyzeSong(s.score, s.xml);
    expect(a.key.name).toBe('C major');
    expect(new Set(a.chords.map((c) => c.label))).toEqual(new Set(['C', 'F', 'G']));
  });

  it('Ode to Joy: 16 bars that stay in time', () => {
    const s = builtinSong('ode');
    const rh = s.score.events.filter((e) => e.staff === 1).map((e) => e.note.replace(/\d/, ''));
    expect(rh.slice(0, 15).join(' ')).toBe('E E F G G F E D C C D E E D D');
    expect(s.score.measureCount).toBe(16);
    // every bar's chord starts on the bar line, so the hands line up
    const lh = s.score.events.filter((e) => e.staff === 2);
    expect(lh.every((e) => e.startBeats % 4 === 0)).toBe(true);
  });

  it('only claims a lesson for songs whose notes it has', () => {
    const all = [SONGS.featured, ...SONGS.trending, ...SONGS.learn];
    const has = new Set(all.filter((s) => scoreForSong(s.id)).map((s) => s.title));
    expect([...has].sort()).toEqual(['Ode to Joy', 'Twinkle Twinkle']);
    expect(scoreForSong(SONGS.featured.id)).not.toBeNull(); // the big card must play
    expect(courseForSong('s1')).toBeNull();
  });

  it('counts Twinkle once, whichever tab it was learned from', () => {
    expect(courseForSong('s6')!.item.id).toBe('k3');
  });
});
