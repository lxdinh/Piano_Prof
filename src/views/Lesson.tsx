// Piano Professor — Lesson 1 player ("Lesson 1.html" ported to RN).
// Topbar (close · section progress · skip · hearts/XP · hardware pill),
// mascot + typewriter speech bubble + line controls, stage widgets
// (ticks / quiz / follow-the-light / song strip / next), 61-key keyboard
// with LED strip. Start + complete overlays. Sim or BLE board backend.
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAppTheme } from '../theme/AppTheme';
import { useApp } from '../state/AppState';
import { useRouter } from '../nav/Router';
import { useStage } from '../theme/responsive';
import { useT } from '../i18n/useT';
import { Fonts } from '../theme/tokens';
import Icon, { IconName } from '../ui/Icon';
import Maestro from '../ui/Maestro';
import ConnectRow from '../ui/ConnectRow';
import PPButton from '../ui/PPButton';
import Piano from '../ui/Piano';
import PopupCard from '../ui/PopupCard';
import { Segmented, StatChip } from '../ui/atoms';
import { IconButton } from '../ui/Screen';
import GlyphIcon, { GlyphName } from '../ui/GlyphIcon';
import { LESSON_1, Lesson1, SongConfig, noteToMidi, KEY_LOW_MIDI, KEY_HIGH_MIDI, SHOW_LYRICS } from '../lesson1/data';
import { BITES, Bite } from '../lesson1/firstLesson';
import { lessonFor } from '../data/lessonCatalog';
import { itemOrder } from '../data/progress';
import { HwStatus, SimulatorPiano, HwMode } from '../lesson1/hal';
import { useHardware } from '../state/HardwareProvider';
import { LessonEngine, EngineUI, Speech, Cues, SongCtl } from '../lesson1/engine';
import * as pianoEngine from '../audio/pianoEngine';

type Stage =
  | { kind: 'ticks'; count: number; filled: number; success: boolean }
  | { kind: 'quiz'; options: string[]; correct: number | null; wrong: { i: number; label: string } | null }
  | { kind: 'follow'; n: number; cur: number; name: string; done: boolean[] }
  | { kind: 'practice'; chips: string[]; at: number }
  | { kind: 'song'; title: string; showLyrics: boolean; chart: { chord: string; lyric: string }[]; leftHand: boolean; statuses: string[]; beat: number }
  | null;

const CARD_W = 104;

/** What the learner did, counted from the lesson itself so it is always true. */
function lessonFacts(lesson: Lesson1) {
  const all = lesson.steps.flatMap((s) => s.segments);
  const chords = new Set(all.flatMap((s) => (s.type === 'waitChord' || s.type === 'waitChordCount' ? [s.notes.join()] : [])));
  const songs = new Set(all.flatMap((s) =>
    (s.type === 'playAlong' ? [s.song] : s.type === 'bite' && (BITES[s.id] as Bite).song ? [s.id] : [])));
  return { parts: lesson.steps.length, chords: chords.size, songs: songs.size };
}

function SpeechButton({ icon, label, onPress, active }: {
  icon: IconName; label: string; onPress: () => void; active?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={{ top: 8, bottom: 8, left: 3, right: 3 }}
      style={{
        width: 38, height: 38, borderRadius: 19, borderWidth: 2, alignItems: 'center', justifyContent: 'center',
        borderColor: active ? colors.streakDark : colors.line, backgroundColor: active ? colors.streak : colors.surface2,
      }}
    >
      <Icon name={icon} size={17} color={active ? '#fff' : colors.inkSoft} />
    </Pressable>
  );
}

export default function Lesson() {
  const { colors } = useAppTheme();
  const { completeItem, loseHeart, activeProfile, premium } = useApp();
  const tr = useT();
  const { params, go, back, reward } = useRouter();
  const { isTablet } = useStage();
  const insets = useSafeAreaInsets();
  const kbH = isTablet ? 300 : 168; // keyboard grows on the roomy tablet canvas
  const awardedRef = useRef(false);
  const item = params.item ?? itemOrder()[0]; // opened on its own: the first lesson
  const itemId: string = item.id;
  // A generated song course arrives as params.lesson (see songLessonGenerator);
  // a Learn-tab card finds its own in the catalog. Each resumes under its own key.
  const lesson: Lesson1 = params.lesson ?? lessonFor(itemId) ?? LESSON_1;
  const resumeKey = `pp_course_${itemId}_step`;
  const title: string = tr.item(itemId, item.title);
  const facts = lessonFacts(lesson);

  const [phase, setPhase] = useState<'start' | 'run' | 'complete'>('start');
  const [savedStep, setSavedStep] = useState(0);
  // The facade is app-wide, so it may already be on a paired board — seed the
  // toggle from it rather than assuming the simulator.
  const { hw } = useHardware();
  const [mode, setMode] = useState<HwMode>(() => hw.mode);
  const [status, setStatus] = useState<HwStatus>(() => hw.backend.status);
  // What Maestro has said so far, and (recorded lines only) what is still to come.
  const [bubble, setBubble] = useState({ said: '', rest: '' });
  const [talking, setTalking] = useState(false);
  const [mood, setMood] = useState('teach');
  const [paused, setPaused] = useState(false);
  const [progressSt, setProgressSt] = useState({ step: 0, seg: 0, total: 1 });
  const [stage, setStage] = useState<Stage>(null);
  const [nextVisible, setNextVisible] = useState(false);
  const [ledSnap, setLedSnap] = useState<Record<number, string>>({});
  const [downs, setDowns] = useState<Record<number, boolean>>({});
  const [xpTotal, setXpTotal] = useState(0);
  const [completeXp, setCompleteXp] = useState(0);
  const [shaky, setShaky] = useState<string[]>([]);
  const stars = shaky.length ? 2 : 3;
  const [starsIn, setStarsIn] = useState(0);

  const engineRef = useRef<LessonEngine | null>(null);
  // The engine is built once; this keeps its wrongAnswer hook pointing at the
  // current profile's loseHeart without tearing the lesson down to rebind it.
  const loseHeartRef = useRef(loseHeart);
  useEffect(() => { loseHeartRef.current = loseHeart; }, [loseHeart]);
  const typeTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const typePausedRef = useRef(false);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const baseMood = useRef('teach');
  const nextCbRef = useRef<(() => void) | null>(null);
  const quizPickRef = useRef<((i: number) => void) | null>(null);
  const laterRef = useRef<(() => void) | null>(null);
  const stageTokenRef = useRef(0);
  const songScrollRef = useRef<ScrollView | null>(null);

  const typeText = useCallback((text: string) => new Promise<void>((res) => {
    if (typeTimer.current) clearInterval(typeTimer.current);
    let i = 0;
    setBubble({ said: '', rest: '' });
    typeTimer.current = setInterval(() => {
      if (typePausedRef.current) return;
      i++;
      setBubble({ said: text.slice(0, i), rest: '' });
      if (i >= text.length) { if (typeTimer.current) clearInterval(typeTimer.current); res(); }
    }, 26);
  }), []);

  // ── subscribe to the shared hardware + build the engine once ──
  // The facade belongs to HardwareProvider; this screen only attaches listeners
  // and must detach them on unmount, never dispose the radio.
  useEffect(() => {
    const offs = [
      hw.onLed((snap) => {
        const rec: Record<number, string> = {};
        snap.forEach((c, m) => { rec[m] = c; });
        setLedSnap(rec);
      }),
      hw.onStatus((s) => setStatus(s)),
      hw.onNoteOn((n) => {
        setDowns((d) => ({ ...d, [noteToMidi(n)]: true }));
        if (hw.mode === 'sim') pianoEngine.playMidi(noteToMidi(n), 0.5).catch(() => {});
      }),
      hw.onNoteOff((n) => setDowns((d) => { const nd = { ...d }; delete nd[noteToMidi(n)]; return nd; })),
    ];

    const ui: EngineUI = {
      KB: {
        setDown: (note, on) => setDowns((d) => {
          const nd = { ...d };
          if (on) nd[noteToMidi(note)] = true; else delete nd[noteToMidi(note)];
          return nd;
        }),
        clearDowns: () => setDowns({}),
      },
      progress: (step, seg, total) => setProgressSt({ step, seg, total }),
      mood: (m, revertMs) => {
        setMood(m);
        if (moodTimer.current) clearTimeout(moodTimer.current);
        if (revertMs) moodTimer.current = setTimeout(() => setMood(baseMood.current), revertMs);
        else baseMood.current = m;
      },
      mascotTalking: (on) => setTalking(on),
      mascotAppear: () => {},
      typeText,
      typeTextInstant: (text) => { if (typeTimer.current) clearInterval(typeTimer.current); setBubble({ said: text, rest: '' }); },
      sayWords: (said, rest) => { if (typeTimer.current) clearInterval(typeTimer.current); setBubble({ said, rest }); },
      setPaused: (on) => setPaused(on),
      setTypePaused: (on) => { typePausedRef.current = on; },
      clearStage: () => { stageTokenRef.current++; setStage(null); setNextVisible(false); },
      clearStageSoon: (ms) => {
        const tk = stageTokenRef.current;
        setTimeout(() => { if (tk === stageTokenRef.current) { setStage(null); } }, ms);
      },
      showTicks: (count) => {
        stageTokenRef.current++;
        setStage({ kind: 'ticks', count, filled: 0, success: false });
        return {
          fill: (n) => setStage((s) => (s?.kind === 'ticks' ? { ...s, filled: n } : s)),
          success: () => setStage((s) => (s?.kind === 'ticks' ? { ...s, success: true } : s)),
        };
      },
      showQuiz: (options, onPick) => {
        stageTokenRef.current++;
        quizPickRef.current = onPick;
        setStage({ kind: 'quiz', options, correct: null, wrong: null });
        return {
          wrong: (i, label) => setStage((s) => (s?.kind === 'quiz' ? { ...s, wrong: { i, label } } : s)),
          correct: (i) => setStage((s) => (s?.kind === 'quiz' ? { ...s, correct: i, wrong: null } : s)),
        };
      },
      showNext: (cb) => { stageTokenRef.current++; nextCbRef.current = cb; setNextVisible(true); },
      showFollow: (n) => {
        stageTokenRef.current++;
        setStage({ kind: 'follow', n, cur: -1, name: '—', done: Array(n).fill(false) });
        return {
          current: (i, name) => setStage((s) => (s?.kind === 'follow' ? { ...s, cur: i, name } : s)),
          done: (i) => setStage((s) => {
            if (s?.kind !== 'follow') return s;
            const done = [...s.done]; done[i] = true;
            return { ...s, done, cur: s.cur === i ? -1 : s.cur };
          }),
          all: () => setStage((s) => (s?.kind === 'follow' ? { ...s, done: s.done.map(() => true), cur: -1, name: '✓' } : s)),
        };
      },
      showPractice: (chips, onLater) => {
        stageTokenRef.current++;
        laterRef.current = onLater;
        setStage({ kind: 'practice', chips, at: 0 });
        return { at: (n) => setStage((s) => (s?.kind === 'practice' ? { ...s, at: n } : s)) };
      },
      showSong: (seg: SongConfig, title: string, showLyrics: boolean): SongCtl => {
        stageTokenRef.current++;
        const n = seg.chart.length;
        setStage({ kind: 'song', title, showLyrics, chart: seg.chart, leftHand: !!seg.leftHandColor, statuses: Array(n).fill('idle'), beat: -1 });
        const setSt = (i: number, st: string, doneBefore = false) => setStage((s) => {
          if (s?.kind !== 'song') return s;
          const statuses = s.statuses.map((cur, j) =>
            (j === i ? st : doneBefore && j < i ? 'done' : cur === 'gate' || cur === 'playing' || cur === 'preview' ? 'idle' : cur));
          return { ...s, statuses };
        });
        return {
          gate: (i) => { setSt(i, 'gate', true); songScrollRef.current?.scrollTo({ x: Math.max(0, i * CARD_W - 120), animated: true }); },
          hit: (i) => setStage((s) => {
            if (s?.kind !== 'song') return s;
            const statuses = [...s.statuses]; statuses[i] = 'playing';
            return { ...s, statuses };
          }),
          preview: (i) => setStage((s) => {
            if (s?.kind !== 'song') return s;
            const statuses = [...s.statuses]; if (statuses[i] === 'idle') statuses[i] = 'preview';
            return { ...s, statuses };
          }),
          beat: (b) => setStage((s) => (s?.kind === 'song' ? { ...s, beat: b } : s)),
          end: () => setStage((s) => (s?.kind === 'song' ? { ...s, statuses: s.statuses.map(() => 'done'), beat: -1 } : s)),
        };
      },
      awardXP: (amount, total) => setXpTotal(total),
      // A wrong quiz answer is what a heart actually costs. `loseHeart` is a
      // no-op for Premium, so the unlimited-hearts perk needs no branch here.
      // Called through a ref so that rebinding it never rebuilds the engine.
      wrongAnswer: () => loseHeartRef.current(),
      completeScreen: (xp, left) => { setCompleteXp(xp); setShaky([...left]); setPhase('complete'); },
      hideComplete: () => setPhase((p) => (p === 'complete' ? 'run' : p)),
      prefLyrics: () => SHOW_LYRICS,
    };

    engineRef.current = new LessonEngine(lesson, hw, ui, resumeKey);

    AsyncStorage.getItem(resumeKey).then((v) => {
      const s = Math.min(Math.max(parseInt(v ?? '0', 10) || 0, 0), lesson.steps.length - 1);
      setSavedStep(s);
    }).catch(() => {});

    return () => {
      engineRef.current?.stop();
      offs.forEach((off) => off());
      hw.ledClear();
      Speech.cancel();
      if (typeTimer.current) clearInterval(typeTimer.current);
      pianoEngine.stopAll().catch(() => {});
    };
  }, [typeText, hw, lesson, resumeKey]);

  // complete: staggered stars + write rewards to the profile (once per finish)
  useEffect(() => {
    if (phase !== 'complete') { setStarsIn(0); return; }
    if (!awardedRef.current) {
      awardedRef.current = true;
      // Every part was played right → 3 stars; one or two left for next time → 2.
      completeItem(itemId, stars, completeXp);
      reward('gems', stars); // one per star, as applyCompletion pays
    }
    const ts = Array.from({ length: stars }, (_, i) => setTimeout(() => { setStarsIn(i + 1); Cues.star(i); }, 500 + i * 360));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const switchMode = (m: HwMode) => {
    setMode(m);
    hw.setMode(m);
    setDowns({});
  };

  const startLesson = (from: number) => {
    setPhase('run');
    engineRef.current?.start(from);
  };

  const sim = hw.backend as SimulatorPiano | undefined;
  const isSim = mode === 'sim';
  const hearts = activeProfile?.hearts ?? 5;

  // Out of hearts stops the lesson. Leaving unmounts this screen, and the
  // cleanup already stops the engine and detaches its listeners, so there is
  // nothing to tear down here. Premium never reaches zero.
  useEffect(() => {
    if (premium || phase !== 'run' || hearts > 0) return;
    go('upsell', { reason: 'hearts' });
  }, [premium, phase, hearts, go]);

  const pillColor = isSim || status.state === 'connected' ? colors.green : status.state === 'connecting' ? colors.gold : colors.streak;
  const pillLabel = isSim ? 'Screen keys' : status.state === 'connected' ? (status.detail || 'Connected') : status.state === 'connecting' ? 'Connecting…' : 'Not connected';
  // Waiting for notes from a piano that is not there would leave the lesson
  // stuck on its first question.
  const ready = isSim || status.state === 'connected';

  // "Which note is glowing?" is no question if the key has its name on it.
  const asking = stage?.kind === 'quiz' && stage.correct === null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      {/* ── topbar ── */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 14, paddingVertical: 4 }}>
        <IconButton icon="close" label="Leave lesson" onPress={back} size={24} color={colors.inkSoft} />
        <View style={{ flex: 1, flexDirection: 'row', gap: 5 }}>
          {lesson.steps.map((s, i) => {
            const fill = i < progressSt.step ? 1 : i === progressSt.step ? progressSt.seg / Math.max(1, progressSt.total) : 0;
            return (
              <Pressable
                key={i} onPress={() => engineRef.current?.gotoStep(i)} hitSlop={{ top: 16, bottom: 16 }}
                accessibilityRole="button" accessibilityLabel={`Go to part ${i + 1}: ${s.title}`}
                style={{ flex: 1, height: 12, borderRadius: 999, backgroundColor: colors.line, overflow: 'hidden' }}
              >
                <View style={{ width: `${Math.round(fill * 100)}%`, height: '100%', borderRadius: 999, backgroundColor: colors.green }} />
              </Pressable>
            );
          })}
        </View>
        <IconButton icon="skip" label="Skip this step" onPress={() => engineRef.current?.skip()} size={19} color={colors.inkSoft} />
        <StatChip kind="hearts" value={premium ? '∞' : hearts} />
        <StatChip kind="xp" value={xpTotal} />
        <Pressable
          onPress={() => switchMode(isSim ? 'ble' : 'sim')} hitSlop={6}
          accessibilityRole="button" accessibilityLabel={`Playing on: ${pillLabel}. Tap to switch`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.surface, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12, maxWidth: 170 }}
        >
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: pillColor }} />
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: Fonts.family.bold, fontSize: 12.5, color: colors.inkSoft }}>{pillLabel}</Text>
        </Pressable>
      </View>

      {/* ── talk row ── */}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 18 }}>
        <View>
          <Maestro mood={mood} size={78} bg="#FFF0CE" ring={talking ? 4 : 0} ringColor="#58CC0266" float />
        </View>
        <View style={{ flex: 1, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 2, borderColor: colors.line, borderBottomWidth: 5, paddingVertical: 10, paddingHorizontal: 14, minHeight: 62, flexDirection: 'row', alignItems: 'center' }}>
          <Text accessibilityLabel={bubble.said + (bubble.rest ? ` ${bubble.rest}` : '')} style={{ flex: 1, fontFamily: Fonts.family.bold, fontSize: 17, lineHeight: 23, color: colors.ink }}>
            {bubble.said}
            {!!bubble.rest && <Text style={{ color: colors.inkFaint }}>{bubble.said ? ' ' : ''}{bubble.rest}</Text>}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6, marginLeft: 8 }}>
            <SpeechButton icon="chevronLeft" label="Previous line" onPress={() => engineRef.current?.prevLine()} />
            <SpeechButton icon="refresh" label="Say it again" onPress={() => engineRef.current?.replayLine()} />
            <SpeechButton icon={paused ? 'play' : 'pause'} label={paused ? 'Carry on' : 'Pause'} active={paused} onPress={() => engineRef.current?.pauseToggle()} />
          </View>
        </View>
      </View>

      {/* ── stage ── */}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 }}>
        {stage?.kind === 'ticks' && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            {Array.from({ length: stage.count }, (_, i) => {
              const done = i < stage.filled;
              return (
                <View key={i} style={{
                  width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: done ? colors.green : colors.surface,
                  borderWidth: 3, borderColor: done ? colors.greenDark : colors.line,
                  borderStyle: done ? 'solid' : 'dashed',
                }}>
                  {done ? <Icon name="check" size={20} color="#fff" /> : <Text style={{ fontFamily: Fonts.family.black, fontSize: 16, color: colors.inkFaint }}>{i + 1}</Text>}
                </View>
              );
            })}
            <Text style={{ fontFamily: Fonts.family.black, fontSize: 14, color: colors.inkFaint, marginLeft: 6 }}>
              {Math.min(stage.filled, stage.count)}/{stage.count}{stage.success ? ' ✓' : ''}
            </Text>
          </View>
        )}

        {stage?.kind === 'quiz' && (
          <View style={{ flexDirection: 'row', gap: 16 }}>
            {stage.options.map((o, i) => {
              const isC = stage.correct === i;
              const isW = stage.wrong?.i === i;
              return (
                <Pressable key={i} onPress={() => { if (stage.correct === null) quizPickRef.current?.(i); }}
                  style={{
                    width: 110, paddingVertical: 18, borderRadius: 18, alignItems: 'center',
                    backgroundColor: isC ? colors.selGreen : colors.surface,
                    borderWidth: 2.5, borderColor: isC ? colors.green : isW ? colors.error : colors.line, borderBottomWidth: 5,
                    opacity: stage.correct !== null && !isC ? 0.45 : 1,
                  }}>
                  <Text style={{ fontFamily: Fonts.family.black, fontSize: 36, color: isW ? colors.errorInk : colors.ink }}>{o}</Text>
                  {isW && (
                    <View style={{ position: 'absolute', bottom: -12, backgroundColor: colors.errorDeep, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10 }}>
                      <Text style={{ fontFamily: Fonts.family.black, fontSize: 11, color: '#fff' }}>{stage.wrong?.label}</Text>
                    </View>
                  )}
                  {isC && (
                    <View style={{ position: 'absolute', top: -12, right: -12, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="check" size={18} color="#fff" />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}

        {stage?.kind === 'follow' && (
          <View style={{ alignItems: 'center', gap: 12 }}>
            <Text style={{ fontFamily: Fonts.family.black, fontSize: 48, color: colors.greenInk }}>{stage.name}</Text>
            <View style={{ flexDirection: 'row', gap: 9 }}>
              {stage.done.map((d, i) => (
                <View key={i} style={{
                  width: 14, height: 14, borderRadius: 7,
                  backgroundColor: d || stage.cur === i ? colors.green : colors.line,
                  transform: stage.cur === i ? [{ scale: 1.25 }] : undefined,
                }} />
              ))}
            </View>
          </View>
        )}

        {stage?.kind === 'practice' && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Text style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 24 : 16, color: colors.greenInk }}>Your turn</Text>
            <View
              style={{ flexDirection: 'row', gap: stage.chips.length > 9 ? 4 : 7 }} accessible
              accessibilityLabel={`${stage.at} of ${stage.chips.length} keys played`}
            >
              {stage.chips.map((c, i) => {
                const done = i < stage.at;
                const now = i === stage.at;
                const size = (stage.chips.length > 9 ? 28 : 36) * (isTablet ? 1.5 : 1);
                return (
                  <View key={i} style={{
                    width: size, height: size, borderRadius: size / 3, alignItems: 'center', justifyContent: 'center',
                    borderWidth: 2.5, borderColor: done || now ? colors.green : colors.line,
                    backgroundColor: done ? colors.green : colors.surface,
                  }}>
                    <Text style={{
                      fontFamily: Fonts.family.black, fontSize: size / 2, lineHeight: size * 0.62,
                      color: done ? '#fff' : now ? colors.greenInk : colors.inkFaint,
                    }}>{c}</Text>
                  </View>
                );
              })}
            </View>
            <PPButton label="Come back later" size={isTablet ? 'md' : 'sm'} variant="ghost" onPress={() => laterRef.current?.()} />
          </View>
        )}

        {stage?.kind === 'song' && (
          <View style={{ width: '100%', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <Text style={{ fontFamily: Fonts.family.black, fontSize: 14, color: colors.inkSoft }}>{stage.title}</Text>
              <View style={{ flexDirection: 'row', gap: 5 }}>
                {[0, 1, 2, 3].map((b) => (
                  <View key={b} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stage.beat === b ? colors.gold : colors.line }} />
                ))}
              </View>
            </View>
            <ScrollView ref={songScrollRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 12, paddingHorizontal: 4 }}>
              {stage.chart.map((bar, i) => {
                const st = stage.statuses[i];
                const active = st === 'gate' || st === 'playing';
                return (
                  <View key={i} style={{
                    width: CARD_W - 10, borderRadius: 14, paddingVertical: 10, alignItems: 'center',
                    backgroundColor: st === 'playing' ? colors.selGreen : colors.surface,
                    borderWidth: 2.5, borderColor: active ? colors.green : st === 'preview' ? '#B5E48A' : colors.line,
                    borderStyle: st === 'preview' ? 'dashed' : 'solid', borderBottomWidth: 4,
                    opacity: st === 'done' ? 0.45 : st === 'idle' ? 0.7 : 1,
                    transform: active ? [{ scale: 1.06 }] : undefined,
                  }}>
                    {active && (
                      <Text style={{ position: 'absolute', top: -11, fontSize: 10.5, fontFamily: Fonts.family.black, color: colors.streakInk, backgroundColor: colors.selGold, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, overflow: 'hidden' }}>
                        {stage.leftHand ? 'Both hands' : 'Right hand'}
                      </Text>
                    )}
                    <Text style={{ fontFamily: Fonts.family.black, fontSize: 30, color: active ? colors.greenInk : colors.inkSoft }}>{bar.chord}</Text>
                    {stage.showLyrics && (
                      <Text numberOfLines={2} style={{ fontFamily: Fonts.family.heavy, fontSize: 11, color: colors.inkSoft, textAlign: 'center', minHeight: 28, paddingHorizontal: 4 }}>{bar.lyric || ' '}</Text>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}

        {nextVisible && (
          <View style={{ position: 'absolute', right: 16, bottom: 4 }}>
            <PPButton label={tr('common.next')} size="sm" variant="green" icon={<Icon name="arrowRight" size={16} color="#fff" />}
              onPress={() => { const cb = nextCbRef.current; nextCbRef.current = null; setNextVisible(false); cb?.(); }} />
          </View>
        )}
      </View>

      {/* ── keyboard (C2–C7, 61 keys) ── */}
      <View style={{ paddingHorizontal: 12, paddingBottom: insets.bottom + 8 }}>
        <Piano
          low={KEY_LOW_MIDI} high={KEY_HIGH_MIDI}
          lit={ledSnap} downs={downs} octaveLabels={!asking}
          interactive={isSim}
          onPressIn={(m) => sim?.keyDown(m)}
          onPressOut={(m) => sim?.keyUp(m)}
          height={kbH} hideNoteNames={asking}
        />
      </View>

      {/* ── start overlay ── */}
      {phase === 'start' && (
        <PopupCard width={isTablet ? 560 : 640} onDismiss={back} closeLabel="Leave lesson">
          <View style={{ flexDirection: isTablet ? 'column' : 'row', alignItems: 'center', gap: isTablet ? 12 : 24, width: '100%' }}>
            <Maestro mood="welcome-piano" size={isTablet ? 116 : 132} bg={colors.selGreen} ring={5} ringColor={colors.surface} float />
            <View style={{ flex: isTablet ? undefined : 1, width: isTablet ? '100%' : undefined, alignItems: isTablet ? 'center' : 'flex-start', gap: 9 }}>
              <View style={{ alignItems: isTablet ? 'center' : 'flex-start', paddingRight: isTablet ? 0 : 36 }}>
                <Text numberOfLines={2} accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 30 : 25, lineHeight: isTablet ? 35 : 29, color: colors.ink, textAlign: isTablet ? 'center' : 'left' }}>{title}</Text>
                <Text numberOfLines={2} style={{ fontFamily: Fonts.family.bold, fontSize: 14, color: colors.inkSoft }}>
                  {[item.sub ? tr.sub(itemId, item.sub) : '', facts.parts > 1 ? `${facts.parts} short parts` : ''].filter(Boolean).join(' — ')}
                </Text>
              </View>
              <Text style={{ fontFamily: Fonts.family.heavy, fontSize: 14, color: colors.ink }}>What will you play on?</Text>
              <View style={{ alignSelf: isTablet ? 'center' : 'flex-start', marginTop: -3 }}>
                <Segmented
                  value={mode}
                  onChange={(v) => switchMode(v as HwMode)}
                  options={[{ value: 'sim', label: 'Screen keys' }, { value: 'ble', label: 'My piano' }]}
                />
              </View>
              {isSim ? (
                <Text style={{ fontFamily: Fonts.family.bold, fontSize: 13, color: colors.inkSoft }}>
                  Tap the keys on screen. Use several fingers for chords.
                </Text>
              ) : (
                <ConnectRow />
              )}
              <PPButton
                label={savedStep > 0 ? `Resume part ${savedStep + 1}` : tr('common.start')} size={isTablet ? 'lg' : 'md'} variant="green"
                disabled={!ready} onPress={() => startLesson(savedStep)} style={{ marginTop: 4 }}
              />
            </View>
          </View>
        </PopupCard>
      )}

      {/* ── complete overlay ── */}
      {phase === 'complete' && (
        <PopupCard width={isTablet ? 600 : 680}>
          <View style={{ flexDirection: isTablet ? 'column' : 'row', alignItems: 'center', gap: isTablet ? 14 : 26, width: '100%' }}>
            <Maestro mood="trophy" size={isTablet ? 128 : 148} bg="#FFE38A" ring={5} ringColor={colors.surface} float />
            <View style={{ flex: isTablet ? undefined : 1, alignItems: isTablet ? 'center' : 'flex-start', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${stars} of 3 stars`}>
                {[0, 1, 2].map((i) => (
                  <View key={i} style={{ opacity: starsIn > i ? 1 : 0.18 }}>
                    <Icon name="star" size={isTablet ? 56 : 42} color={colors.gold} />
                  </View>
                ))}
              </View>
              <Text accessibilityRole="header" style={{ fontFamily: Fonts.family.black, fontSize: isTablet ? 32 : 26, lineHeight: isTablet ? 37 : 30, color: colors.ink }}>{tr('complete.title')}</Text>
              <Text numberOfLines={shaky.length ? 2 : 1} style={{ fontFamily: Fonts.family.bold, fontSize: 15, color: colors.inkSoft }}>
                {shaky.length ? `Worth another go next time: ${shaky.join(', ')}` : title}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginVertical: 4 }}>
                {([
                  ['xp', `+${completeXp} XP`, completeXp],
                  ['songs', plural(facts.songs, 'song played', 'songs played'), facts.songs],
                  ['chord', plural(facts.chords, 'chord learned', 'chords learned'), facts.chords],
                ] as [GlyphName, string, number][]).filter(([, , n]) => n > 0).map(([glyph, label]) => (
                  <View key={glyph} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                    <GlyphIcon name={glyph} size={22} />
                    <Text style={{ fontFamily: Fonts.family.black, fontSize: 16, color: colors.ink }}>{label}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
                <PPButton label={tr('complete.backToLearn')} size="md" variant="green" onPress={() => go('home')} />
                <PPButton label="Play again" size="md" variant="ghost" onPress={() => { setXpTotal(0); if (engineRef.current) { engineRef.current.xp = 0; } startLesson(0); }} />
              </View>
            </View>
          </View>
        </PopupCard>
      )}
    </View>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
