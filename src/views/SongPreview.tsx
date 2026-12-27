// Piano Professor — a song's page: hear it, see its chords, learn it.
//
// Two kinds of song live here. Some ship with their real notes, and those play
// and teach. For the others we only know the name, so the page says so and
// offers the way to get them in: the learner's own sheet music. It used to show
// the same made-up chord chart for every song, and "Learn" opened Lesson 1.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import Icon from '../ui/Icon';
import PPButton from '../ui/PPButton';
import Screen from '../ui/Screen';
import { Song, SONGS, artColors } from '../data/content';
import { courseForSong, scoreForSong } from '../data/lessonCatalog';
import { analyzeSong } from '../omr/analyzeSong';
import { registerImportedSong } from '../omr/importedSongs';
import { SongScore } from '../omr/musicxmlScore';
import { pitchToMidi } from '../omr/songLessonGenerator';
import * as pianoEngine from '../audio/pianoEngine';

/** Play a score through once. Stops when asked, and always when leaving. */
function usePlayback(score: SongScore | null) {
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [bar, setBar] = useState<number | null>(null);

  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setBar(null);
    pianoEngine.stopAll().catch(() => {});
  }, []);

  const start = useCallback(() => {
    if (!score) return;
    stop();
    const at = (sec: number, fn: () => void) => { timers.current.push(setTimeout(fn, sec * 1000)); };
    const secPerBar = (60 / score.tempoBpm) * score.beatsPerMeasure;
    for (let b = 0; b < score.measureCount; b++) at(b * secPerBar, () => setBar(b));
    for (const e of score.events) {
      at(e.start, () => { pianoEngine.playMidi(e.midi, e.staff === 2 ? 0.4 : 0.85).catch(() => {}); });
    }
    at(score.durationSec + 0.4, () => setBar(null));
  }, [score, stop]);

  useEffect(() => stop, [stop]);
  return { bar, playing: bar !== null, start, stop };
}

export default function SongPreview() {
  const { colors } = useAppTheme();
  const { premium } = useApp();
  const { params, go } = useRouter();
  const { isTablet } = useStage();
  const tr = useT();

  const song: Song = params.song ?? SONGS.featured;
  const [c0, c1] = artColors(song.hue);
  const imported = useMemo(() => scoreForSong(song.id), [song.id]);
  const chords = useMemo(
    () => (imported ? analyzeSong(imported.score, imported.xml).chords : []), [imported]);
  const { bar, playing, start, stop } = usePlayback(imported?.score ?? null);
  const locked = !!song.premium && !premium;

  const learn = () => {
    stop();
    if (locked) return go('paywall');
    const course = courseForSong(song.id);
    if (course) go('lesson', course);
  };
  const playAlong = () => {
    if (!imported) return;
    stop();
    if (locked) return go('paywall');
    registerImportedSong(imported);
    go('songPlayer', { songId: imported.id });
  };

  const cover = isTablet ? 176 : 148;
  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: isTablet ? 28 : 22, alignItems: 'center' }}>
        <LinearGradient colors={[c0, c1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={{ width: cover, height: cover, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="music" size={cover * 0.4} color="#ffffff" />
        </LinearGradient>
        <View style={{ flex: 1, gap: 2 }}>
          <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 38 : 30, lineHeight: isTablet ? 43 : 34, color: colors.ink }}>{song.title}</Text>
          <Text numberOfLines={1} style={{ fontFamily: Fonts.family.bold, fontSize: 16, color: colors.inkSoft }}>{song.artist}, {song.level}</Text>
          {imported ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
              <PPButton label={tr('song.learnThis')} size="md" variant="green" onPress={learn} />
              <PPButton
                label={playing ? 'Stop' : tr('song.hearIt')} size="md" variant="white"
                icon={<Icon name={playing ? 'stop' : 'sound'} size={18} color="#2E84AD" />}
                onPress={playing ? stop : start}
              />
            </View>
          ) : (
            <View style={{ marginTop: 8, gap: 12, maxWidth: 480 }}>
              <Text style={{ fontFamily: Fonts.family.heavy, fontSize: 15, lineHeight: 21, color: colors.ink }}>
                We don't have the notes for this song yet. If you have its sheet music, import it and Maestro will build the lesson.
              </Text>
              <View style={{ alignSelf: 'flex-start' }}>
                <PPButton label="Import sheet music" size="md" variant="sky" icon={<Icon name="camera" size={18} color="#fff" />} onPress={() => go('import')} />
              </View>
            </View>
          )}
        </View>
      </View>

      {imported && (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 10 }}>
            <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: 18, color: colors.ink }}>{tr('preview.chart')}</Text>
            <Pressable onPress={playAlong} hitSlop={10} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name="play" size={14} color={colors.skyInk} />
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 15, color: colors.skyInk }}>Watch the keys play it</Text>
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {chords.map((ch) => {
              const on = bar === ch.measure;
              return (
                <Pressable
                  key={ch.measure}
                  onPress={() => { stop(); if (ch.lhNotes.length) pianoEngine.playChord(ch.lhNotes.map((n) => pitchToMidi(n)), 60).catch(() => {}); }}
                  accessibilityRole="button" accessibilityLabel={`Bar ${ch.measure + 1}, ${ch.label ?? 'no chord'}`}
                  style={{
                    width: isTablet ? 84 : 72, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: on ? colors.selGreen : colors.surface,
                    borderWidth: 2, borderColor: on ? colors.green : colors.line, borderBottomWidth: 4,
                  }}
                >
                  <Text style={{ fontFamily: Fonts.family.black, fontSize: 20, lineHeight: 24, color: on ? colors.greenInk : colors.ink }}>{ch.label ?? '–'}</Text>
                  <Text style={{ fontFamily: Fonts.family.bold, fontSize: 11, color: colors.inkFaint }}>{ch.measure + 1}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}
