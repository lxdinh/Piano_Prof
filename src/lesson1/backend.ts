// Piano Professor — what every piano has in common, whichever way it is connected.
//
// LedModel    the app's picture of the light strip, fades included
// PianoBackend key presses in, lights out (the lesson engine only sees this)
// BoardPiano  adds the part shared by every real board: work out which lights
//             changed, and send just those, a few at a time
import { currentLedIndex } from '../ble/calibration';
import {
  DeviceStatus, cmdClearAll, cmdSetBrightness, cmdSetMultiChunked, cmdSetSingle, parseNoteEvent,
} from '../ble/protocol';
import {
  KEY_HIGH_MIDI, KEY_LOW_MIDI, LED_HIGH_MIDI, LED_LOW_MIDI, WRONG_FLASH_MS,
  midiToNote, noteToLedIndex, noteToMidi,
} from './data';

export interface LedEntry { note: string; r: number; g: number; b: number; }
export type LedSnapshot = Map<number, string>; // midi -> css color visible now

/** 'recovery' = the board is running the factory image and needs firmware. */
export interface HwStatus { state: 'idle' | 'sim' | 'connecting' | 'connected' | 'recovery' | 'disconnected' | 'error'; detail: string;
  /** False when keys are heard but there is no light strip (a piano on a USB cable). */
  lights?: boolean; }

type RGB3 = [number, number, number];

// Attack/release envelope — LEDs ramp on/off gradually (teaches note length +
// when to lift) rather than snapping. Brightness carries intended dynamics: the
// caller sends a dimmer colour for a soft note, brighter for a loud one.
const ATTACK_MS = 120;
const RELEASE_MS = 220;

interface Lamp { rgb: RGB3; goal: 0 | 1; since: number; levelAt: number; }

function hslToRgb(h: number, s: number, l: number): RGB3 {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

/* App-side mirror of the strip — the single source of truth for what the strip
   shows. Emits ~25 fps frames that drive BOTH the on-screen strip (css) and the
   real board over BLE (numeric), so fades + brightness appear on the hardware. */
export class LedModel {
  private lamps = new Map<number, Lamp>();
  flashes = new Map<number, number>();
  pulses = new Set<number>();
  fx: { type: string; until: number } | null = null;
  private master = 1; // strip brightness 0..1 (LED settings)
  private palette: RGB3[] = []; // celebration colours (LED settings)
  private subs: ((snap: LedSnapshot) => void)[] = [];
  private frameSubs: ((rgb: Map<number, RGB3>) => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  onChange(cb: (snap: LedSnapshot) => void) { this.subs.push(cb); }
  onFrame(cb: (rgb: Map<number, RGB3>) => void) { this.frameSubs.push(cb); }
  /** Dims the strip only. The on-screen keys stay at full colour: turned down
   *  to 25% they would look nearly black rather than softly lit. */
  setBrightness(v: number) { this.master = Math.max(0, Math.min(1, v)); this.notify(); }
  /** Colours for the celebration light show; empty = the full rainbow. */
  setPalette(colors: RGB3[]) { this.palette = colors; }

  private level(l: Lamp, now: number): number {
    const e = now - l.since;
    return l.goal === 1 ? Math.min(1, l.levelAt + e / ATTACK_MS) : Math.max(0, l.levelAt - e / RELEASE_MS);
  }
  private notify() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const rgb = this.snapshotRgb();
      const css: LedSnapshot = new Map();
      rgb.forEach((c, m) => css.set(m, `rgb(${c[0]},${c[1]},${c[2]})`));
      this.subs.forEach((cb) => cb(css));
      const frame = this.master === 1 ? rgb : this.dim(rgb);
      this.frameSubs.forEach((cb) => cb(frame));
      if (this.animating()) this.notify();
    }, 40);
  }
  private dim(rgb: Map<number, RGB3>): Map<number, RGB3> {
    const out = new Map<number, RGB3>();
    const k = this.master;
    rgb.forEach((c, m) => out.set(m, [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)]));
    return out;
  }
  private animating(): boolean {
    const now = Date.now();
    if (this.fx && now < this.fx.until) return true;
    if (this.pulses.size > 0) return true;
    for (const until of this.flashes.values()) if (now < until) return true;
    for (const l of this.lamps.values()) {
      const lv = this.level(l, now);
      if (l.goal === 1 ? lv < 1 : lv > 0) return true;
    }
    return false;
  }
  private startOff(m: number, now: number) {
    const cur = this.lamps.get(m);
    if (!cur) return;
    this.lamps.set(m, { ...cur, goal: 0, since: now, levelAt: this.level(cur, now) });
    this.pulses.delete(m);
  }
  set(list: LedEntry[]) {
    const now = Date.now();
    list.forEach((l) => {
      const m = noteToMidi(l.note);
      if (noteToLedIndex(m) < 0) return; // C7 etc: silently skip
      if (l.r === 0 && l.g === 0 && l.b === 0) { this.startOff(m, now); return; }
      const cur = this.lamps.get(m);
      this.lamps.set(m, { rgb: [l.r, l.g, l.b], goal: 1, since: now, levelAt: cur ? this.level(cur, now) : 0 });
      this.pulses.delete(m); // a SET stops the pulse
    });
    this.notify();
  }
  off(notes: string[]) {
    const now = Date.now();
    notes.forEach((n) => this.startOff(noteToMidi(n), now));
    this.notify();
  }
  clear() { this.lamps.clear(); this.pulses.clear(); this.flashes.clear(); this.fx = null; this.notify(); }
  effect(name: string, notes: string[]) {
    const now = Date.now();
    if (name === 'redFlash') {
      notes.forEach((n) => { const m = noteToMidi(n); if (noteToLedIndex(m) >= 0) this.flashes.set(m, now + WRONG_FLASH_MS); });
    } else if (name === 'pulse') {
      notes.forEach((n) => { const m = noteToMidi(n); if (this.lamps.has(m)) this.pulses.add(m); });
    } else {
      this.fx = { type: name, until: now + 2000 };
    }
    this.notify();
  }
  /** Numeric enveloped frame at full strength (the strip gets it dimmed). */
  snapshotRgb(): Map<number, RGB3> {
    const out = new Map<number, RGB3>();
    const now = Date.now();
    if (this.fx && now < this.fx.until) {
      for (let m = LED_LOW_MIDI; m <= LED_HIGH_MIDI; m++) {
        if (this.palette.length) {
          const n = this.palette.length;
          const step = Math.floor(m - now / 130);
          out.set(m, this.palette[((step % n) + n) % n]);
          continue;
        }
        const hue = ((((m - 36) * 7) - now / 3.5) % 360 + 360) % 360;
        out.set(m, hslToRgb(hue, 0.95, 0.55));
      }
      return out;
    }
    this.lamps.forEach((l, m) => {
      let lv = this.level(l, now);
      if (lv <= 0 && l.goal === 0) { this.lamps.delete(m); return; }
      if (this.pulses.has(m)) lv *= 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(now / 150));
      out.set(m, [Math.round(l.rgb[0] * lv), Math.round(l.rgb[1] * lv), Math.round(l.rgb[2] * lv)]);
    });
    this.flashes.forEach((until, m) => {
      if (now < until) out.set(m, [255, 64, 64]);
      else this.flashes.delete(m);
    });
    return out;
  }
  /** Css frame (drives the on-screen strip). */
  snapshot(): LedSnapshot {
    const out: LedSnapshot = new Map();
    this.snapshotRgb().forEach((c, m) => out.set(m, `rgb(${c[0]},${c[1]},${c[2]})`));
    return out;
  }
}

/* Shared backend base — event plumbing + LED mirror. Subclasses override _tx*.
   Note events carry velocity (how hard) and a timestamp; note-off also carries
   the hold duration, so the engine can grade dynamics, timing, and note length.
   Extra callback args are ignored by older `(note) => …` listeners. */
export type NoteOnCb = (note: string, vel: number, t: number) => void;
export type NoteOffCb = (note: string, relVel: number, t: number, durationMs: number) => void;
export type PedalCb = (down: boolean) => void;

export abstract class PianoBackend {
  leds = new LedModel();
  status: HwStatus = { state: 'idle', detail: '' };
  private onCbs: NoteOnCb[] = [];
  private offCbs: NoteOffCb[] = [];
  private pedalCbs: PedalCb[] = [];
  private statusCbs: ((s: HwStatus) => void)[] = [];
  private onset = new Map<number, number>(); // midi → note-on time (for duration)

  constructor() {
    // Every enveloped frame drives the hardware (subclass sends it to BLE).
    this.leds.onFrame((rgb) => this.txFrame(rgb));
  }

  onNoteOn(cb: NoteOnCb) { this.onCbs.push(cb); }
  onNoteOff(cb: NoteOffCb) { this.offCbs.push(cb); }
  onPedal(cb: PedalCb) { this.pedalCbs.push(cb); }
  protected emitOn(midi: number, vel: number) {
    if (midi < KEY_LOW_MIDI || midi > KEY_HIGH_MIDI) return;
    const t = Date.now();
    this.onset.set(midi, t);
    const n = midiToNote(midi);
    this.onCbs.forEach((cb) => cb(n, vel, t));
  }
  protected emitOff(midi: number, relVel = 0) {
    if (midi < KEY_LOW_MIDI || midi > KEY_HIGH_MIDI) return;
    const t = Date.now();
    const on = this.onset.get(midi);
    const durationMs = on != null ? t - on : 0;
    this.onset.delete(midi);
    const n = midiToNote(midi);
    this.offCbs.forEach((cb) => cb(n, relVel, t, durationMs));
  }
  protected emitPedal(down: boolean) { this.pedalCbs.forEach((cb) => cb(down)); }
  onStatus(cb: (s: HwStatus) => void) { this.statusCbs.push(cb); cb(this.status); }
  protected setStatus(state: HwStatus['state'], detail = '', lights = true) {
    this.status = { state, detail, lights };
    this.statusCbs.forEach((cb) => cb(this.status));
  }
  async connect(): Promise<void> {}
  dispose() {}
  chordWindowMs(base: number) { return base; }
  // LED commands only update the model; its frames (with the fade envelope) are
  // what actually get sent to the strip, via txFrame.
  ledSet(list: LedEntry[]) { this.leds.set(list); }
  ledOn(note: string, r: number, g: number, b: number) { this.ledSet([{ note, r, g, b }]); }
  ledOff(note: string) { this.ledOffMany([note]); }
  ledOffMany(notes: string[]) { this.leds.off(notes); }
  ledClear() { this.leds.clear(); }
  ledEffect(effect: string, notes: string[]) { this.leds.effect(effect, notes); }
  setBrightness(v: number) { this.leds.setBrightness(v); }
  setPalette(colors: [number, number, number][]) { this.leds.setPalette(colors); }
  /** Send one enveloped frame (midi → rgb) to the board. Sim backend: no-op. */
  protected txFrame(_frame: Map<number, [number, number, number]>) {}
  /**
   * Light ONE physical LED by index, bypassing the note→LED mapping — pass null
   * to clear. Calibration cannot go through the usual note-based path, because
   * discovering that mapping is the whole point of calibrating.
   */
  async calibrateLight(_ledIndex: number | null): Promise<void> {}
  /** LEDs the board reports driving, or null until it has said. */
  get ledCount(): number | null { return null; }
}

/* A real light strip. How the bytes travel is up to the subclass (a phone's
   Bluetooth, or the browser's); what is sent, and when, is the same. */
export abstract class BoardPiano extends PianoBackend {
  private pending = new Map<number, RGB3>();     // ledIndex → rgb still to send
  private lastSent = new Map<number, string>();  // ledIndex → what it was last told
  private timer: ReturnType<typeof setInterval> | null = null;
  private sending = false;
  protected deviceStatus: DeviceStatus | null = null;

  /** Can lights be sent right now? */
  protected abstract get ready(): boolean;
  /** Most bytes one write may hold, protocol overhead included. */
  protected abstract get mtu(): number;
  protected abstract send(bytes: Uint8Array): Promise<unknown>;

  /** True when the board runs only the factory image and needs its software first. */
  get isRecovery(): boolean { return false; }
  get ledCount(): number | null { return this.deviceStatus?.ledCount ?? null; }

  /** The strip has just been connected: draw everything afresh, then keep it up to date. */
  protected startLights() {
    this.pending.clear();
    this.lastSent.clear();
    if (!this.timer) this.timer = setInterval(() => { void this.flush(); }, 40);
  }
  protected stopLights() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.pending.clear();
  }
  /** The strip keeps showing the last colours it was sent, so say "all off" before leaving. */
  protected async goDark(): Promise<void> {
    this.stopLights();
    if (!this.ready) return;
    try { await this.send(cmdClearAll()); } catch { /* it is gone already */ }
  }
  // Diff each enveloped frame against what the strip is currently showing and
  // queue only the LEDs that changed (LEDs that dropped out are set to black).
  protected txFrame(frame: Map<number, RGB3>) {
    const seen = new Set<number>();
    frame.forEach((rgb, midi) => {
      // Where the strip PHYSICALLY sits, which is not necessarily `midi − 36`.
      // Uncalibrated installs fall back to exactly that, so this changes nothing
      // until the learner has actually calibrated. (noteToLedIndex still decides
      // which notes are eligible for an LED at all — that is a keyboard-range
      // question, not a mounting question.)
      const idx = currentLedIndex(midi);
      if (idx < 0) return;
      seen.add(idx);
      const key = `${rgb[0]},${rgb[1]},${rgb[2]}`;
      if (this.lastSent.get(idx) !== key) { this.pending.set(idx, rgb); this.lastSent.set(idx, key); }
    });
    for (const idx of [...this.lastSent.keys()]) {
      if (!seen.has(idx)) { this.pending.set(idx, [0, 0, 0]); this.lastSent.delete(idx); }
    }
  }
  /** One batch at a time: on a slow link the changes pile up in `pending`, where a
   *  newer colour replaces an older one, instead of queueing ever further behind. */
  private async flush() {
    if (this.sending || !this.ready || !this.pending.size) return;
    this.sending = true;
    const entries = [...this.pending];
    this.pending.clear();
    try {
      // SET_MULTI frames, split to the negotiated MTU. The firmware draws on
      // every write, so there is no commit step.
      for (const f of cmdSetMultiChunked(entries.map(([index, rgb]) => ({ index, rgb })), this.mtu)) {
        // eslint-disable-next-line no-await-in-loop
        await this.send(f);
      }
    } catch {
      // Lost on the way. A light that is meant to stay on would never be sent
      // again (nothing changes any more), so put back what has no newer colour.
      entries.forEach(([idx, rgb]) => { if (!this.pending.has(idx)) this.pending.set(idx, rgb); });
    } finally {
      this.sending = false;
    }
  }
  /**
   * Calibration target. Written straight to the strip rather than through the
   * LedModel, so it is unaffected by the mapping being calibrated. The model is
   * empty during calibration, so the 40 ms flush loop has nothing to overwrite
   * it with; `lastSent` is reset so the next real frame redraws from scratch.
   */
  async calibrateLight(ledIndex: number | null) {
    if (!this.ready) return;
    this.pending.clear();
    this.lastSent.clear();
    try {
      await this.send(ledIndex == null ? cmdClearAll() : cmdSetSingle(ledIndex, 0x58, 0xcc, 0x02));
    } catch { /* the learner can retry the step */ }
  }
  /** Board-side brightness (0..255), mirroring the LED-settings slider. */
  async setDeviceBrightness(level: number) {
    if (!this.ready) return;
    try { await this.send(cmdSetBrightness(level)); } catch { /* ignore */ }
  }
  /**
   * Note events arrive as the firmware's 4-byte frame
   * `[type(0=off,1=on), midiNote, velocity, source]` — NOT raw MIDI. Velocity
   * and hold duration still reach the grader, because PianoBackend timestamps
   * emitOn/emitOff itself. The board sends no sustain-pedal event, so the
   * pedal stays up until the firmware grows CC64 support.
   */
  protected onNoteFrame(bytes: Uint8Array) {
    const ev = parseNoteEvent(bytes);
    if (!ev) return;
    if (ev.on && ev.velocity > 0) this.emitOn(ev.midiNote, ev.velocity);
    else this.emitOff(ev.midiNote, ev.velocity);
  }
}
