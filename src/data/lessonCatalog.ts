// Piano Professor — which lesson each card on the Learn tab actually opens.
//
// Every card used to open the same Lesson 1, whatever its title said, and they
// all shared one saved position: finishing half of "Pop Chords I" resumed
// "Jazz Voicings" half way through. Lesson 1 was written as one long session
// whose sections cover four of the cards, so each card now opens its own part;
// First 3 Notes and Twinkle Twinkle have lessons of their own.
//
// Cards without an entry here have no lesson written yet. The Learn tab shows
// them as coming soon — never locked behind Premium, because paying for a
// lesson that does not exist is worse than waiting for it.
//
// TO ADD A LESSON: write its steps, add the card's id below, and it unlocks.
import { LESSON_1, Lesson1, LessonStep, Segment } from '../lesson1/data';
import { generateSongLesson } from '../omr/songLessonGenerator';
import { builtinSong } from './builtinSongs';

/** Sections of Lesson 1, by position in the script. */
const PART = { firstTouch: 0, sevenNotes: 1, fourChords: 2, followLight: 3, firstSongs: 4, feeling: 5, leftHand: 6 };

const ENDING = new Set<Segment['type']>(['awardXP', 'lessonCompleteScreen']);

/** Cut a complete lesson out of Lesson 1: chosen sections, then one ending. */
function fromLesson1(parts: number[], xp: number, closing: string): Lesson1 {
  const steps: LessonStep[] = parts.map((i) => {
    const src = LESSON_1.steps[i];
    return {
      title: src.title,
      // The script's own sign-off belongs to the full session, not to a part.
      segments: src.segments.filter((s) =>
        !ENDING.has(s.type) && !(s.type === 'typeSay' && s.text.startsWith('Lesson 1 complete'))),
    };
  });
  const last = steps[steps.length - 1];
  // A closing "Next" button would only stand between the learner and the finish.
  while (last.segments.length && last.segments[last.segments.length - 1].type === 'nextButton') last.segments.pop();
  last.segments.push(
    { type: 'typeSay', text: closing },
    { type: 'ledOn', notes: 'all', color: 'rainbow', effect: 'celebration' },
    { type: 'pause', ms: 1600 },
    { type: 'ledOff', notes: 'all' },
    { type: 'awardXP', amount: xp },
    { type: 'lessonCompleteScreen' },
  );
  return { steps };
}

/** C, D, E: each note on its own, then a real tune that needs nothing else. */
const FIRST_THREE_NOTES: Lesson1 = { steps: [
  { title: 'Meet C, D and E', segments: [
    { type: 'mascot', action: 'appear' },
    { type: 'typeSay', text: 'Today you learn three notes. They sit side by side, one for each finger.' },
    ...(([['C4', 'C', 'thumb'], ['D4', 'D', 'second finger'], ['E4', 'E', 'middle finger']] as const).flatMap(
      ([note, name, finger]): Segment[] => [
        { type: 'ledOn', notes: [note], color: 'green' },
        { type: 'typeSay', text: `This is ${name}. Play it 3 times with your ${finger}.` },
        { type: 'waitPressCount', note, count: 3, showTicks: true },
        { type: 'ledOff', notes: 'all' },
      ])),
    { type: 'nextButton' },
  ] },
  { title: 'Up and down', segments: [
    { type: 'ledOn', notes: ['C4', 'D4', 'E4'], color: 'green' },
    { type: 'typeSay', text: 'Now walk up: C, D, E.' },
    { type: 'waitPressOrdered', notes: ['C4', 'D4', 'E4'], turnOffOnPress: true },
    { type: 'ledOn', notes: ['C4', 'D4', 'E4'], color: 'green' },
    { type: 'typeSay', text: 'And back down: E, D, C.' },
    { type: 'waitPressOrdered', notes: ['E4', 'D4', 'C4'], turnOffOnPress: true },
    { type: 'ledOn', notes: ['D4'], color: 'green' },
    { type: 'quiz', mode: 'multipleChoice', question: 'Which note is glowing?', options: ['C', 'D', 'E'], answer: 1,
      retryUntilCorrect: true, onWrong: { label: 'Not that one' }, onCorrect: { typeSay: 'Yes, D is the one in the middle!' } },
    { type: 'ledOff', notes: 'all' },
    { type: 'nextButton' },
  ] },
  { title: 'Hot Cross Buns', segments: [
    { type: 'typeSay', text: 'Those three notes are already a song. This one is called Hot Cross Buns.' },
    // One bar per line, so the lights always show only what comes next.
    ...[['E4', 'D4', 'C4'], ['E4', 'D4', 'C4'], ['C4', 'C4', 'C4', 'C4'], ['D4', 'D4', 'D4', 'D4'], ['E4', 'D4', 'C4']].flatMap(
      (bar): Segment[] => {
        const same = bar.every((n) => n === bar[0]);
        return [
          { type: 'ledOn', notes: [...new Set(bar)], color: 'green' },
          same
            ? { type: 'typeSay', text: `Now ${bar[0][0]}, four times, nice and even.` }
            : { type: 'typeSay', text: `${bar.map((n) => n[0]).join(', ')}.` },
          same
            ? { type: 'waitPressCount', note: bar[0], count: bar.length, showTicks: true }
            : { type: 'waitPressOrdered', notes: bar, turnOffOnPress: true },
          { type: 'ledOff', notes: 'all' },
        ];
      }),
    { type: 'typeSay', text: 'Three notes, one real song. Well done!' },
    { type: 'ledOn', notes: 'all', color: 'rainbow', effect: 'celebration' },
    { type: 'pause', ms: 1600 },
    { type: 'ledOff', notes: 'all' },
    { type: 'awardXP', amount: 20 },
    { type: 'lessonCompleteScreen' },
  ] },
] };

const LESSONS: Record<string, () => Lesson1> = {
  k2: () => fromLesson1([PART.firstTouch], 20, 'You found Middle C, your home base. Every pianist starts there!'),
  k1: () => FIRST_THREE_NOTES,
  k3: () => generateSongLesson(builtinSong('twinkle')).lesson,
  k4: () => fromLesson1([PART.feeling], 20, 'Loud and soft, both under your control. Well played!'),
  e1: () => fromLesson1([PART.sevenNotes, PART.fourChords, PART.followLight, PART.firstSongs], 50, 'Four chords and two songs. You are playing real music!'),
  e2: () => fromLesson1([PART.leftHand], 50, 'Both hands together. That is a big step!'),
};

const cache = new Map<string, Lesson1>();

/** Is there a real lesson behind this card? */
export const hasLesson = (itemId: string): boolean => itemId in LESSONS;

export function lessonFor(itemId: string): Lesson1 | null {
  const make = LESSONS[itemId];
  if (!make) return null;
  let lesson = cache.get(itemId);
  if (!lesson) { lesson = make(); cache.set(itemId, lesson); }
  return lesson;
}

/** Songs-tab entries that ship with their real notes. */
const SONG_SCORES: Record<string, Parameters<typeof builtinSong>[0]> = { s6: 'twinkle', s7: 'ode' };

/** A Songs-tab song's score, or null when we only know its name. */
export function scoreForSong(songId: string) {
  const id = SONG_SCORES[songId];
  return id ? builtinSong(id) : null;
}

/** What to open to learn a Songs-tab song. Twinkle is also a Learn-tab card, so
 *  finishing it in either place counts once, in both. */
export function courseForSong(songId: string) {
  const score = scoreForSong(songId);
  if (!score) return null;
  const c = generateSongLesson(score);
  const id = songId === 's6' ? 'k3' : c.id;
  return { item: { id, title: c.title, sub: c.subtitle, kind: 'song' as const }, lesson: c.lesson };
}
