// Piano Professor — piano keyboard + LED strip (RN port of ds-piano.jsx).
// White keys flex evenly; black keys are absolutely positioned by measured
// width. `lit` maps MIDI → glow color (LED guidance). onPlay fires per press.
//
// TOUCH. The keyboard is one touch surface that works out which key each finger
// is on, rather than a row of buttons. It has to be: React Native lets only one
// button be pressed at a time, and Android reports every finger as belonging to
// whichever view the FIRST one landed on. With a button per key, playing C-E-G
// together registered as just C.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, LayoutChangeEvent, StyleSheet, GestureResponderEvent, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useStageScale } from '../nav/StageScale';
import { Fonts } from '../theme/tokens';
import * as haptics from '../feedback/haptics';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
export const midiName = (m: number) => NOTE_NAMES[((m % 12) + 12) % 12];

function buildKeys(low: number, high: number) {
  const all: number[] = [];
  for (let m = low; m <= high; m++) all.push(m);
  const whites = all.filter((m) => !isBlack(m));
  const blacks = all.filter(isBlack).map((m) => ({ midi: m, leftWhite: whites.indexOf(m - 1) }));
  return { whites, blacks };
}

const KEY_GAP = 2; // px between white keys — geometry below must match

// Gap-aware geometry shared by the LED strip and the black keys, so dots and
// black keys stay centred on key boundaries across the whole width.
function keyGeometry(width: number, whiteCount: number) {
  const kw = (width - (whiteCount - 1) * KEY_GAP) / whiteCount;
  const whiteCenter = (i: number) => i * (kw + KEY_GAP) + kw / 2;
  const boundaryCenter = (leftWhite: number) => (leftWhite + 1) * (kw + KEY_GAP) - KEY_GAP / 2;
  return { kw, whiteCenter, boundaryCenter };
}

const FRAME_H = 14; // felt above the keys (8) + wood below them (6)
const BLACK_W = 0.62; // black-key width, as a share of a white key
const BLACK_H = 0.62; // black-key height, as a share of the keyboard

/**
 * Which key is at (x, y), in the keyboard's own units, or null if none is.
 * Black keys sit on top, so they win wherever they overlap a white one.
 */
export function keyAt(
  x: number, y: number, low: number, high: number, width: number, height: number,
): number | null {
  if (width <= 0 || x < 0 || x > width || y < 0 || y > height) return null;
  const { whites, blacks } = buildKeys(low, high);
  const { kw, boundaryCenter } = keyGeometry(width, whites.length);
  if (y <= height * BLACK_H) {
    const hit = blacks.find((b) => Math.abs(x - boundaryCenter(b.leftWhite)) <= (kw * BLACK_W) / 2);
    if (hit) return hit.midi;
  }
  const i = Math.min(whites.length - 1, Math.floor(x / (kw + KEY_GAP)));
  return whites[i] ?? null;
}

/** A single LED. Outside LedStrip on purpose: defined inside, React saw a new
 *  component every frame and rebuilt every dot 25 times a second. */
/** Colours at full strength have at least this much of their strongest part. */
const FULL = 140;
/** A dim light on a white key is a pale tint of its colour. Used as it is, the
 *  darker shade meant for the strip turned the key almost black. */
export function onWhite(c: string): string {
  const m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(c);
  if (!m) return c;
  const rgb = m.slice(1).map(Number);
  const pale = 255 * (1 - Math.min(1, Math.max(...rgb) / FULL));
  return pale ? `rgb(${rgb.map((v) => Math.min(255, Math.round(v + pale))).join(',')})` : c;
}

function Dot({ x, c }: { x: number; c?: string }) {
  return (
    <View style={{
      position: 'absolute', top: 6, left: x - 6,
      width: 12, height: 12, borderRadius: 6,
      backgroundColor: c || '#2a241c',
      shadowColor: c || '#000', shadowOpacity: c ? 0.9 : 0, shadowRadius: c ? 6 : 0, shadowOffset: { width: 0, height: 0 },
      elevation: c ? 6 : 0,
    }} />
  );
}

export function LedStrip({ low, high, lit, width }: {
  low: number; high: number; lit: Record<number, string>; width: number;
}) {
  const { whites, blacks } = buildKeys(low, high);
  const { whiteCenter, boundaryCenter } = keyGeometry(width, whites.length);
  return (
    <View style={{ height: 24, marginHorizontal: 5, marginBottom: 4, borderRadius: 8, backgroundColor: '#201a14', overflow: 'hidden' }}>
      {whites.map((m, i) => <Dot key={`w${m}`} x={whiteCenter(i)} c={lit[m]} />)}
      {blacks.map((b) => <Dot key={`b${b.midi}`} x={boundaryCenter(b.leftWhite)} c={lit[b.midi]} />)}
    </View>
  );
}

interface Props {
  low?: number; high?: number;
  lit?: Record<number, string>;
  labels?: Record<number, string>;
  /** Fires the moment a key goes down (not when the finger lifts). */
  onPlay?: (midi: number) => void;
  /** True key-hold events. When onPressIn is set, onPlay is not used. */
  onPressIn?: (midi: number) => void;
  onPressOut?: (midi: number) => void;
  /** Externally-driven held keys (e.g. professor demo playback). */
  downs?: Record<number, boolean>;
  /** Show C2…C7 octave markers on the C keys. */
  octaveLabels?: boolean;
  height?: number;
  led?: boolean;
  interactive?: boolean;
  hideNoteNames?: boolean;
}

export default function Piano({
  low = 55, high = 84, lit = {}, labels = {}, onPlay, onPressIn, onPressOut,
  downs = {}, octaveLabels = false,
  height = 200, led = true, interactive = true, hideNoteNames = false,
}: Props) {
  const { whites, blacks } = buildKeys(low, high);
  const [w, setW] = useState(0);
  const [pressed, setPressed] = useState<Record<number, boolean>>({});
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const innerW = Math.max(0, w - 10); // container has 5px horizontal padding
  const { kw, boundaryCenter } = keyGeometry(innerW, whites.length);
  const blackW = kw * BLACK_W;
  const keyH = height - (led ? 28 : 0) - FRAME_H;

  // ── fingers ──
  const scale = useStageScale();
  const fingers = useRef(new Map<string, number>()); // finger id → key
  // Where the first finger of a gesture landed, on the screen and on the
  // keyboard. Every later finger is placed relative to it: on Android only the
  // first one comes with a correct position inside a scaled view.
  const anchor = useRef<{ pageX: number; pageY: number; x: number; y: number } | null>(null);
  const cb = useRef({ onPlay, onPressIn, onPressOut });
  cb.current = { onPlay, onPressIn, onPressOut };

  const showPressed = useCallback((m: number, on: boolean) => {
    setPressed((p) => {
      if (!!p[m] === on) return p;
      const n = { ...p };
      if (on) n[m] = true; else delete n[m];
      return n;
    });
  }, []);

  const down = useCallback((id: string, m: number) => {
    if (fingers.current.has(id)) return;
    // Two fingers on one key are one press.
    const already = [...fingers.current.values()].includes(m);
    fingers.current.set(id, m);
    if (already) return;
    haptics.tap();
    showPressed(m, true);
    if (cb.current.onPressIn) cb.current.onPressIn(m);
    else cb.current.onPlay?.(m);
  }, [showPressed]);

  const up = useCallback((id: string) => {
    const m = fingers.current.get(id);
    if (m == null) return;
    fingers.current.delete(id);
    if ([...fingers.current.values()].includes(m)) return;
    showPressed(m, false);
    cb.current.onPressOut?.(m);
  }, [showPressed]);

  const upAll = useCallback(() => {
    [...fingers.current.keys()].forEach(up);
    anchor.current = null;
  }, [up]);
  // Leaving the screen (or locking the keyboard) mid-press must not leave a
  // note held down forever.
  useEffect(() => { if (!interactive) upAll(); }, [interactive, upAll]);
  useEffect(() => () => upAll(), [upAll]);

  const onTouchStart = (e: GestureResponderEvent) => {
    const touches = e.nativeEvent.changedTouches ?? [];
    touches.forEach((t) => {
      if (!anchor.current) {
        // The web build reports positions in screen units; phones in our own.
        const k = Platform.OS === 'web' ? scale : 1;
        anchor.current = { pageX: t.pageX, pageY: t.pageY, x: t.locationX / k, y: t.locationY / k };
      }
      const a = anchor.current;
      const m = keyAt(
        a.x + (t.pageX - a.pageX) / scale, a.y + (t.pageY - a.pageY) / scale,
        low, high, innerW, keyH,
      );
      if (m != null) down(String(t.identifier), m);
    });
  };
  const onTouchEnd = (e: GestureResponderEvent) => {
    (e.nativeEvent.changedTouches ?? []).forEach((t) => up(String(t.identifier)));
  };

  /** Screen readers cannot press on a position, so each key is also a button. */
  const keyA11y = (m: number) => (interactive ? {
    accessible: true,
    accessibilityRole: 'button' as const,
    accessibilityLabel: `${midiName(m).replace('#', ' sharp')} ${Math.floor(m / 12) - 1}`,
    accessibilityActions: [{ name: 'activate' }],
    onAccessibilityAction: () => { down('a11y', m); up('a11y'); },
  } : {});

  return (
    <View style={{ width: '100%' }}>
      {led && w > 0 && <LedStrip low={low} high={high} lit={lit} width={innerW} />}
      <View onLayout={onLayout} style={{
        height: keyH + FRAME_H, borderRadius: 16, overflow: 'hidden',
        backgroundColor: '#2f271e', paddingHorizontal: 5, paddingBottom: 6,
      }}>
        {/* felt */}
        <View style={{ height: 6, backgroundColor: '#a52a2a', borderBottomLeftRadius: 3, borderBottomRightRadius: 3, marginBottom: 2 }} />
        <View
          testID="piano-keys"
          style={{ height: keyH, position: 'relative' }}
          onStartShouldSetResponder={() => interactive}
          onResponderTerminationRequest={() => false}
          {...({ onResponderStart: onTouchStart, onResponderEnd: onTouchEnd } as object)}
          onResponderRelease={upAll}
          onResponderTerminate={upAll}
        >
          {/* white keys */}
          <View pointerEvents="none" style={{ flexDirection: 'row', height: '100%', gap: KEY_GAP }}>
            {whites.map((m) => {
              const c = lit[m] && onWhite(lit[m]); const isP = pressed[m] || downs[m];
              const octLabel = octaveLabels && m % 12 === 0 ? `C${Math.floor(m / 12) - 1}` : null;
              return (
                <View
                  key={m} {...keyA11y(m)}
                  style={{
                    flex: 1, borderTopLeftRadius: 3, borderTopRightRadius: 3, borderBottomLeftRadius: 8, borderBottomRightRadius: 8,
                    backgroundColor: c ? c : isP ? '#CDEFAC' : '#fffef9', overflow: 'hidden',
                    justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 8,
                    shadowColor: c || '#000', shadowOpacity: c ? 0.7 : 0, shadowRadius: c ? 10 : 0, elevation: c ? 5 : 0,
                    transform: isP ? [{ translateY: 2 }] : undefined,
                  }}>
                  {c ? <LinearGradient colors={['#ffffff', c]} style={StyleSheet.absoluteFill} pointerEvents="none" /> : null}
                  {(labels[m] || (c && !hideNoteNames)) ? (
                    <Text style={{ fontSize: 13, fontFamily: Fonts.family.black, color: c ? '#1F4A00' : '#776E54' }}>
                      {labels[m] ?? midiName(m)}
                    </Text>
                  ) : octLabel ? (
                    <Text style={{ fontSize: 10, fontFamily: Fonts.family.black, color: isP ? '#357A00' : '#8B8168' }}>{octLabel}</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
          {/* black keys */}
          {w > 0 && blacks.map((b) => {
            const c = lit[b.midi]; const isP = pressed[b.midi] || downs[b.midi];
            const center = boundaryCenter(b.leftWhite);
            return (
              <View
                key={b.midi} pointerEvents="none" {...keyA11y(b.midi)}
                style={{
                  position: 'absolute', top: 0, height: `${BLACK_H * 100}%`,
                  left: center - blackW / 2, width: blackW,
                  borderTopLeftRadius: 2, borderTopRightRadius: 2, borderBottomLeftRadius: 6, borderBottomRightRadius: 6,
                  backgroundColor: c ? c : isP ? '#58CC02' : '#161616', overflow: 'hidden',
                  justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 6,
                  shadowColor: c || '#000', shadowOpacity: c ? 0.8 : 0.5, shadowRadius: c ? 8 : 3, elevation: 6,
                  transform: isP ? [{ translateY: 2 }] : undefined,
                }}>
                {c && !hideNoteNames && (
                  <Text style={{ fontSize: 9, fontFamily: Fonts.family.black, color: '#fff' }}>{midiName(b.midi)}</Text>
                )}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}
