// Piano Professor — songs that ship with the app, note for note.
//
// Public-domain melodies only. Each one is written out as plain notes and run
// through the same path as an imported score, so it gets the falling-notes
// player and a full generated course without any special cases.
import { buildMusicXml, NoteIn } from '../omr/musicxmlWriter';
import { parseMusicXmlScore } from '../omr/musicxmlScore';
import { ImportedSong } from '../omr/importedSongs';

const PITCH: Record<string, number> = { G3: 55, C: 60, D: 62, E: 64, F: 65, G: 67, A: 69 };

/** Left-hand triads, low enough to stay clear of the melody. */
const TRIAD: Record<string, number[]> = { C: [48, 52, 55], F: [41, 45, 48], G: [43, 47, 50] };

/** "C C G:2" → notes: a letter is one beat, ":n" makes it n beats long. */
function melody(line: string): NoteIn[] {
  let at = 0;
  return line.trim().split(/\s+/).map((tok) => {
    const [name, beats] = tok.split(':');
    const durBeats = beats ? Number(beats) : 1;
    const note = { midi: PITCH[name], startBeats: at, durBeats };
    at += durBeats;
    return note;
  });
}

/** One chord per bar. */
function chords(line: string, beatsPerBar: number): NoteIn[] {
  return line.trim().split(/\s+/).flatMap((name, bar) =>
    TRIAD[name].map((midi) => ({ midi, startBeats: bar * beatsPerBar, durBeats: beatsPerBar })));
}

interface Builtin { title: string; composer: string; bpm: number; beats: number; rh: string; lh: string; }

const TWINKLE_A = 'C C G G A A G:2 F F E E D D C:2';
const TWINKLE_B = 'G G F F E E D:2';
const ODE_A = 'E E F G G F E D C C D E';

const SCORES: Record<string, Builtin> = {
  twinkle: {
    title: 'Twinkle Twinkle', composer: 'Traditional', bpm: 84, beats: 2,
    rh: `${TWINKLE_A} ${TWINKLE_B} ${TWINKLE_B} ${TWINKLE_A}`,
    lh: 'C C F C F C G C  C F C G  C F C G  C C F C F C G C',
  },
  ode: {
    title: 'Ode to Joy', composer: 'Beethoven', bpm: 100, beats: 4,
    rh: `${ODE_A} E:1.5 D:0.5 D:2 ${ODE_A} D:1.5 C:0.5 C:2
         D D E C D E:0.5 F:0.5 E C D E:0.5 F:0.5 E D C D G3:2
         ${ODE_A} D:1.5 C:0.5 C:2`,
    lh: 'C G C G  C G C C  G C G G  C G C C',
  },
};

export type BuiltinSongId = 'twinkle' | 'ode';

const built = new Map<string, ImportedSong>();

export function builtinSong(id: BuiltinSongId): ImportedSong {
  const hit = built.get(id);
  if (hit) return hit;
  const s = SCORES[id];
  const xml = buildMusicXml({
    title: s.title, composer: s.composer, tempoBpm: s.bpm,
    beatsPerMeasure: s.beats, beatType: 4, fifths: 0,
    rh: melody(s.rh), lh: chords(s.lh, s.beats),
  });
  const song: ImportedSong = {
    id: `builtin-${id}`, title: s.title, xml, score: parseMusicXmlScore(xml), pageCount: 1,
  };
  built.set(id, song);
  return song;
}
