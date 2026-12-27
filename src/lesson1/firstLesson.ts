// Piano Professor — the first lesson: from "which key is which?" to a real tune.
//
// It follows the order beginners meet in a good first lesson (the keyboard, the
// landmark notes, five notes under five fingers, then a whole scale) but in small
// bites: a few seconds of teaching with the piano playing under the words, then
// the learner tries it. The marks inside the lines are explained in ./talk.ts.
//
// Every line is recorded. After changing the WORDS of a line, record it again
// (tools/voice/README.md), or that line falls back to the device's own voice.
import type { Lesson1, Segment } from './data';

/** What the learner is asked to play after a teaching line. */
export type Practice =
  /** These keys, in this order. The green light shows the way. */
  | { kind: 'follow'; notes: string[] }
  /** Any key with one of these names, `count` times, each one different.
   *  Nothing glows at first, because finding it is the exercise. */
  | { kind: 'find'; steps: string[][]; different?: 'key' | 'name'; show: string[] };

export interface Bite {
  id: string;
  /** Plain name, for "practise this next time". */
  name: string;
  /** Marked-up teaching line. */
  teach: string;
  /** A slower, simpler second explanation, used only if the first did not land. */
  again: string;
  practice: Practice;
  /** This one is a whole piece, not an exercise. */
  song?: boolean;
}

const follow = (notes: string): Practice => ({ kind: 'follow', notes: notes.split(' ') });

export const BITES = {
  // ── Meet your piano ──
  twos: {
    id: 'twos', name: 'Groups of two black keys',
    teach: 'Look at the black keys. They sit in little groups. {C#4+D#4}Two of them here, {F#4+G#4+A#4}then three of them here. {C#4,D#4,F#4,G#4,A#4,C#5,D#5/290}Two, three, two, three, all the way along. {go}Find any group of two, and play both keys.',
    again: 'Let\'s look together. {~C#4+D#4}These two sit side by side, with a gap on either side of them. {C#4}This one, {D#4}and this one. {go}Press them both.',
    practice: { kind: 'find', steps: [['C#', 'D#'], ['C#', 'D#']], different: 'name', show: ['C#4', 'D#4'] },
  },
  middleC: {
    id: 'middleC', name: 'Middle C',
    teach: 'Now find the two black keys nearest the middle. {C4}The white key just to the left of them is Middle C. {C4}It\'s your home, {C4}and every lesson starts from here. {go}Put your right thumb on it, and play it three times.',
    again: 'Go to the two black keys in the middle, and slide off their left edge. {C4}There. {C4}That\'s your C. {go}Follow the green light with your thumb, three times.',
    practice: follow('C4 C4 C4'),
  },
  // ── Notes that never move ──
  allC: {
    id: 'allC', name: 'Finding every C',
    teach: 'Here\'s a lovely secret. {C4}C looks the same everywhere. {C3}Two black keys, {C5}and C is right beside them, on the left. {C2,C3,C4,C5,C6/360}Low ones, high ones, they are all C. {go}Find three different ones, anywhere you like.',
    again: 'Look for two black keys, then step to the left. {C3}Here is one. {C4}Here is another. {C5}And one more. {go}Press the three green keys.',
    practice: { kind: 'find', steps: [['C'], ['C'], ['C']], different: 'key', show: ['C3', 'C4', 'C5'] },
  },
  findF: {
    id: 'findF', name: 'Telling C and F apart',
    teach: 'Now look at the groups of three. {F4}The white key just to the left of them is F. {C4}C sits beside two, {F4}and F sits beside three. With those two notes, you will never get lost. {go}Play a C, and then an F.',
    again: 'Two black keys, {C4}that means C. Three black keys, {F4}that means F. {go}Now you. Press one green key, and then the next.',
    practice: { kind: 'find', steps: [['C'], ['F']], show: ['C4', 'F4'] },
  },
  // ── Five notes, five fingers ──
  threeUp: {
    id: 'threeUp', name: 'C, D and E',
    teach: 'Thumb back on Middle C, and let the next two fingers rest on the keys beside it. {C4}Thumb plays C, {D4}next finger D, {E4}middle finger E. Keep your hand round, as if it\'s holding a small ball. {go}Now you play all three.',
    again: 'Nice and slow, one finger for each key. {C4}C. {D4}D. {E4}E. {go}Follow the green light, one key at a time.',
    practice: follow('C4 D4 E4'),
  },
  fiveUp: {
    id: 'fiveUp', name: 'Five notes up',
    teach: 'You have two fingers left. {F4}Ring finger plays F, {G4}little finger plays G. And now the whole hand, {C4,D4,E4,F4,G4/480}one finger after another, like walking up five small steps. {go}Your turn, from C up to G.',
    again: 'Let\'s climb slowly. {C4}C, {D4}D, {E4}E, {F4}F, {G4}G. No rush at all. {go}Wait for each green light, then press.',
    practice: follow('C4 D4 E4 F4 G4'),
  },
  fiveDown: {
    id: 'fiveDown', name: 'Five notes down',
    teach: 'What goes up can come back down. {G4,F4,E4,D4,C4/480}Start with your little finger, and let every finger take its turn until you\'re home. {go}Start on G, and walk down to C.',
    again: 'Little finger first. {G4}G, {F4}F, {E4}E, {D4}D, {C4}C. {go}Now you, one green light at a time.',
    practice: follow('G4 F4 E4 D4 C4'),
  },
  upAndDown: {
    id: 'upAndDown', name: 'Up and back again',
    teach: 'Let\'s join them up. {C4,D4,E4,F4,G4,F4,E4,D4,C4/450}Hold each note until the next one begins, so there is no gap between them. That is what makes it sound like music. {go}Up to G, and back home to C.',
    again: 'First, the way up. {C4}C, {D4}D, {E4}E, {F4}F, {G4}G. Then turn around. {F4}F, {E4}E, {D4}D, {C4}C. {go}Take your time, and follow the green.',
    practice: follow('C4 D4 E4 F4 G4 F4 E4 D4 C4'),
  },
  // ── Your first real scale ──
  tuck: {
    id: 'tuck', name: 'The thumb tuck',
    teach: 'A full scale has eight notes, but you only have five fingers. So pianists use a little trick. {C4}C, {D4}D, {E4}E, then the thumb slips under your hand, {F4}and plays F. We call it the thumb tuck. {go}Try it slowly.',
    again: 'It\'s all about the thumb. {C4}Thumb, {D4}second finger, {E4}third finger. Now slide your thumb underneath, {F4}and land on F. {go}Go as slowly as you like.',
    practice: follow('C4 D4 E4 F4'),
  },
  topHalf: {
    id: 'topHalf', name: 'The top of the scale',
    teach: 'After the tuck, your hand opens out again, with a finger for every key that\'s left. {F4}F, {G4}G, {A4}A, {B4}B, and a {C5}brand new C at the top. {go}Start with your thumb on F, and climb.',
    again: 'Thumb on F this time. {F4}F, {G4}G, {A4}A, {B4}B, {C5}C. {go}Five fingers, five keys. Follow the green.',
    practice: follow('F4 G4 A4 B4 C5'),
  },
  scaleUp: {
    id: 'scaleUp', name: 'The C major scale, going up',
    teach: 'Now put it all together. {C4,D4,E4,F4,G4,A4,B4,C5/460}This is the C major scale, eight notes you have heard a thousand times. Did you hear it come home at the end? {go}Thumb on Middle C, tuck after E, and off you go.',
    again: 'We\'ll take it in two halves. {C4}C, {D4}D, {E4}E, and tuck. {F4}F, {G4}G, {A4}A, {B4}B, {C5}C. {go}Follow the green, all the way up.',
    practice: follow('C4 D4 E4 F4 G4 A4 B4 C5'),
  },
  scaleDown: {
    id: 'scaleDown', name: 'The C major scale, coming down',
    teach: 'Coming down is the same trick, backwards. {C5,B4,A4,G4,F4/470}Five fingers walk down to F, then your middle finger crosses over the top, {E4,D4,C4/470}to E, and you\'re nearly home. {go}Start on the high C, and come down.',
    again: 'From the top. {C5}C, {B4}B, {A4}A, {G4}G, {F4}F. Now cross over. {E4}E, {D4}D, {C4}C. {go}Gently, one green light at a time.',
    practice: follow('C5 B4 A4 G4 F4 E4 D4 C4'),
  },
  // ── Your first song ──
  odeOne: {
    id: 'odeOne', name: 'Ode to Joy, first line',
    teach: 'You already know enough to play a real song. Thumb on Middle C, five fingers ready. It begins on your middle finger. {E4}E, {E4}E, {F4}F, {G4}G. {go}Now you.',
    again: 'Middle finger, twice. {E4}E, {E4}E. Then two steps up. {F4}F, {G4}G. {go}Your turn.',
    practice: follow('E4 E4 F4 G4'),
  },
  odeTwo: {
    id: 'odeTwo', name: 'Ode to Joy, second line',
    teach: 'Then the tune turns around, and walks back down. {G4}G, {F4}F, {E4}E, {D4}D. You have done this before. {go}Start on G.',
    again: 'Four steps down. {G4}G, {F4}F, {E4}E, {D4}D. {go}Little finger first, and follow the green.',
    practice: follow('G4 F4 E4 D4'),
  },
  odeThree: {
    id: 'odeThree', name: 'Ode to Joy, the ending',
    teach: 'Now it goes home. {C4}C, {C4}C, {D4}D, {E4}E. And here is the ending. {E4}E, {D4}D, {D4}D. {go}Seven notes. Take it slowly.',
    again: 'Two small pieces. First, {C4}C, {C4}C, {D4}D, {E4}E. Then, {E4}E, {D4}D, {D4}D. {go}Follow the green.',
    practice: follow('C4 C4 D4 E4 E4 D4 D4'),
  },
  odeAll: {
    id: 'odeAll', name: 'Ode to Joy, all together',
    teach: 'Listen to it all together. {E4,E4,F4,G4,G4,F4,E4,D4,C4,C4,D4,E4,E4*1.5,D4*.5,D4*2/470}This is the Ode to Joy, by Beethoven, and in a moment it\'s going to be you playing it. Don\'t worry about speed, because slow is how everybody learns it. Ready? {go}It\'s all yours.',
    again: 'We\'ll go in small steps. The green light always shows the next key, so all you have to do is follow it. {E4,E4,F4,G4/560}It starts like this. {go}Whenever you\'re ready.',
    practice: follow('E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4 D4 D4'),
    song: true,
  },
} satisfies Record<string, Bite>;

export type BiteId = keyof typeof BITES;

/** Lines that open and close the lesson, with nothing to play back. */
export const TALKS = {
  welcome: '[warmly] Hello, and welcome! I\'m Maestro. {C4,E4,G4,C5/330}And this is your piano. When a key glows {~C4}blue, that\'s me playing. When it glows {=E4}green, it\'s your turn. Let\'s start with something easy.',
  finish: '[warmly] Listen to you! {C4+E4+G4}You found your way around the keys, {F4+A4+C5}you played a whole scale, {G4+B4+D5}and you played Beethoven. {C4,E4,G4,C5/260}What a wonderful first lesson. See you at the next one!',
} as const;

/** Short reactions, shared by every bite. Several of each, so they don't grate. */
export const REACTIONS = {
  praise: ['Lovely!', 'That\'s it.', 'Yes, just like that.', 'Beautiful.', 'Nicely done.', 'Well played.'],
  hint: ['Almost. Look for the green light.', 'Not quite. Try the green one.', 'Close! The green key is next.'],
  slower: ['No problem. Let\'s slow it down.', 'That one is tricky. Here it is again.'],
  later: ['That\'s all right. We\'ll come back to this one later.', 'Let\'s leave that one for now, and come back to it.'],
  back: ['Now, let\'s go back to one from before. It\'s often easier the second time.', 'Let\'s have one more look at something from earlier.'],
  gotIt: ['There it is! You\'ve got it now.'],
  keep: ['That one needs a little more time, and that\'s normal. It will be waiting for you.'],
  waiting: ['Take your time. I\'ll show you once more.'],
} as const;
export type Reaction = keyof typeof REACTIONS;

/** Every recorded line, by clip name. The voice tools read this too. */
export function allLines(): Record<string, string> {
  const out: Record<string, string> = { ...TALKS };
  for (const b of Object.values(BITES) as Bite[]) { out[b.id] = b.teach; out[`${b.id}-again`] = b.again; }
  for (const [k, lines] of Object.entries(REACTIONS)) lines.forEach((t, i) => { out[`${k}-${i + 1}`] = t; });
  return out;
}

const bites = (...ids: BiteId[]): Segment[] => ids.map((id) => ({ type: 'bite', id }));

export const FIRST_LESSON: Lesson1 = { steps: [
  { title: 'Meet your piano', segments: [
    { type: 'mascot', action: 'appear' }, { type: 'talk', clip: 'welcome' },
    ...bites('twos', 'middleC'), { type: 'comeBack' },
  ] },
  { title: 'Notes that never move', segments: [...bites('allC', 'findF'), { type: 'comeBack' }] },
  { title: 'Five notes, five fingers', segments: [...bites('threeUp', 'fiveUp', 'fiveDown', 'upAndDown'), { type: 'comeBack' }] },
  { title: 'Your first real scale', segments: [...bites('tuck', 'topHalf', 'scaleUp', 'scaleDown'), { type: 'comeBack' }] },
  { title: 'Your first song', segments: [
    ...bites('odeOne', 'odeTwo', 'odeThree', 'odeAll'), { type: 'comeBack', last: true },
    { type: 'ledOn', notes: 'all', color: 'rainbow', effect: 'celebration' },
    { type: 'talk', clip: 'finish' },
    { type: 'ledOff', notes: 'all' },
    { type: 'awardXP', amount: 30 },
    { type: 'lessonCompleteScreen' },
  ] },
] };
