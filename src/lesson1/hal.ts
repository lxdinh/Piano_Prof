// Piano Professor — the ways to play: on-screen keys, or a real board.
//
//   SimulatorPiano  the keys on the screen
//   BLEPiano        the board, from the phone app (react-native-ble-plx)
//   WebPiano        the board, from a browser on a computer (webPiano.ts)
//   HwFacade        what the screens talk to; swaps one for another underneath
//
// BLE GATT: the contract lives in src/ble/constants + src/ble/protocol, which
// track the SHIPPING ESP32-S3 firmware (firmware/controller). Summary:
//   Service     f0a1d2c3-0001-… — LEDs + note events
//   LED command f0a1d2c3-0002-… (write)   SET_MULTI frames, drawn immediately
//   Note event  f0a1d2c3-0003-… (notify)  [type, midiNote, velocity, source]
//   Status      f0a1d2c3-0004-… (read)    [ledCount, fwMajor, fwMinor, source]
//   OTA service f0a1d2c3-0010-… — present alone when the board is in recovery
//   ledIndex = midiNote − 36 (C2=36→LED0 … B6=95→LED59); C7 has NO LED.
//   Writes coalesced per 40ms tick and split to the negotiated MTU.

import { Platform, PermissionsAndroid } from 'react-native';
import { BleManager, Device, Characteristic, Subscription, State } from 'react-native-ble-plx';
import {
  BLE_SERVICE_UUID, BLE_CHAR_LED_CMD, BLE_CHAR_NOTE_EVENT,
  BLE_CHAR_DEVICE_STATUS, BLE_OTA_SERVICE_UUID,
} from '../ble/constants';
import { parseDeviceStatus } from '../ble/protocol';
import { base64ToBytes, bytesToBase64 } from '../ble/base64';
import {
  BoardPiano, HwStatus, LedEntry, LedSnapshot, NoteOffCb, NoteOnCb, PedalCb, PianoBackend,
} from './backend';
import { KEY_LOW_MIDI, KEY_HIGH_MIDI } from './data';
import { WebPiano } from './webPiano';

export * from './backend';

const SIM_CLICK_SUSTAIN_MS = 1000; // tapped keys stay "held" this long

/* SimulatorPiano — on-screen board, no hardware needed.
   tap: press now, auto-release after 1s (sequential taps build chords);
   hold (pressIn/pressOut): true held keys — multi-touch chords work. */
export class SimulatorPiano extends PianoBackend {
  private held = new Map<number, { downAt: number; timer: ReturnType<typeof setTimeout> | null }>();
  constructor() { super(); this.setStatus('sim', 'Simulator — tap the keys'); }
  async connect() { this.setStatus('sim', 'Simulator ready'); }
  press(midi: number) {
    if (midi < KEY_LOW_MIDI || midi > KEY_HIGH_MIDI) return;
    const rec = this.held.get(midi);
    if (rec) { if (rec.timer) clearTimeout(rec.timer); this.held.delete(midi); this.emitOff(midi); }
    this.emitOn(midi, 100);
    this.held.set(midi, { downAt: Date.now(), timer: setTimeout(() => this.release(midi), SIM_CLICK_SUSTAIN_MS) });
  }
  keyDown(midi: number) {
    if (midi < KEY_LOW_MIDI || midi > KEY_HIGH_MIDI) return;
    const rec = this.held.get(midi);
    if (rec) {
      // No timer = a finger is still down: a duplicate event, not a new press.
      if (!rec.timer) return;
      // Otherwise the finger already lifted and the note is only ringing out.
      // Pressing again is a real second press. Ignoring it meant "play C three
      // times" silently dropped every tap less than a second after the last.
      clearTimeout(rec.timer);
      this.held.delete(midi);
      this.emitOff(midi);
    }
    this.emitOn(midi, 100);
    this.held.set(midi, { downAt: Date.now(), timer: null });
  }
  keyUp(midi: number) {
    const rec = this.held.get(midi);
    if (!rec) return;
    const elapsed = Date.now() - rec.downAt;
    const wait = Math.max(0, SIM_CLICK_SUSTAIN_MS - elapsed);
    if (rec.timer) clearTimeout(rec.timer);
    rec.timer = setTimeout(() => this.release(midi), wait);
  }
  release(midi: number) {
    const rec = this.held.get(midi);
    if (!rec) return;
    if (rec.timer) clearTimeout(rec.timer);
    this.held.delete(midi);
    this.emitOff(midi);
  }
  dispose() { [...this.held.keys()].forEach((m) => this.release(m)); }
}

/* Android runtime BLE permissions. The manifest declares them, but Android 12+
   (API 31) requires BLUETOOTH_SCAN/CONNECT to be granted at runtime, and every
   Android version needs FINE_LOCATION for a BLE scan (our manifest doesn't opt
   out with neverForLocation). Without this, startDeviceScan fails on the first
   connect. iOS prompts automatically from the Info.plist usage strings. */
async function ensureBlePermissions(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const api = typeof Platform.Version === 'number' ? Platform.Version : parseInt(String(Platform.Version), 10);
  const P = PermissionsAndroid.PERMISSIONS;
  const wanted = api >= 31
    ? [P.BLUETOOTH_SCAN, P.BLUETOOTH_CONNECT, P.ACCESS_FINE_LOCATION]
    : [P.ACCESS_FINE_LOCATION];
  const res = await PermissionsAndroid.requestMultiple(wanted);
  const denied = wanted.filter((p) => res[p] !== PermissionsAndroid.RESULTS.GRANTED);
  if (denied.length) {
    throw new Error('Bluetooth permission is off — allow it in Settings, then reconnect.');
  }
}

/* Wait until the adapter is powered on (it may still be initialising right
   after launch, or be switched off). Rejects with a clear message if BT is off. */
function waitForBluetoothOn(manager: BleManager, timeoutMs = 6000): Promise<void> {
  return new Promise((resolve, reject) => {
    let sub: Subscription | null = null;
    const to = setTimeout(() => { sub?.remove(); reject(new Error('Bluetooth is off — turn it on to connect.')); }, timeoutMs);
    sub = manager.onStateChange((state) => {
      if (state === State.PoweredOn) { clearTimeout(to); sub?.remove(); resolve(); }
      else if (state === State.PoweredOff || state === State.Unauthorized) {
        clearTimeout(to); sub?.remove();
        reject(new Error(state === State.Unauthorized ? 'Bluetooth permission is off — allow it in Settings.' : 'Bluetooth is off — turn it on to connect.'));
      }
    }, true); // emitCurrentState: fires immediately with the present state
  });
}

/* BLEPiano — the real ESP32-S3 board over react-native-ble-plx. */
let sharedManager: BleManager | null = null;
function getManager(): BleManager {
  if (!sharedManager) sharedManager = new BleManager();
  return sharedManager;
}

export class BLEPiano extends BoardPiano {
  private device: Device | null = null;
  private charLed: Characteristic | null = null;
  private keySub: Subscription | null = null;
  private recovery = false;

  constructor() { super(); this.setStatus('idle', 'Not connected'); }

  async connect() {
    try {
      this.setStatus('connecting', 'Checking Bluetooth…');
      await ensureBlePermissions();
      const manager = getManager();
      await waitForBluetoothOn(manager);
      this.setStatus('connecting', 'Scanning for your board…');
      // Scan for BOTH services. A board in recovery advertises only the OTA
      // service — filtering on the main service alone would make exactly the
      // boards that need new firmware invisible.
      const device = await new Promise<Device>((resolve, reject) => {
        const to = setTimeout(() => { manager.stopDeviceScan(); reject(new Error('No board found — is it powered on?')); }, 12000);
        manager.startDeviceScan([BLE_SERVICE_UUID, BLE_OTA_SERVICE_UUID], null, (err, d) => {
          if (err) { clearTimeout(to); manager.stopDeviceScan(); reject(err); return; }
          if (d) { clearTimeout(to); manager.stopDeviceScan(); resolve(d); }
        });
      });
      this.setStatus('connecting', `Connecting to ${device.name ?? 'board'}…`);
      this.device = await device.connect();
      this.device.onDisconnected(() => {
        this.charLed = null;
        this.stopLights();
        this.setStatus('disconnected', 'Connection lost');
      });
      await this.device.discoverAllServicesAndCharacteristics();
      try { await this.device.requestMTU(185); } catch { /* default MTU still fits chunks */ }

      const svcs = await this.device.services();
      const has = (uuid: string) => svcs.some((s) => s.uuid.toLowerCase() === uuid.toLowerCase());

      // Recovery mode is a legitimate state, not a failure: the factory image
      // has no LEDs and no note events until real firmware is pushed to it.
      if (!has(BLE_SERVICE_UUID) && has(BLE_OTA_SERVICE_UUID)) {
        this.recovery = true;
        this.setStatus('recovery', this.device.name ?? 'Module needs firmware');
        return;
      }
      this.recovery = false;

      this.keySub = this.device.monitorCharacteristicForService(
        BLE_SERVICE_UUID, BLE_CHAR_NOTE_EVENT,
        (err, ch) => { if (!err && ch?.value) this.onNoteFrame(base64ToBytes(ch.value)); },
      );
      const svc = svcs.find((s) => s.uuid.toLowerCase() === BLE_SERVICE_UUID.toLowerCase());
      const chars = svc ? await svc.characteristics() : [];
      this.charLed = chars.find((c) => c.uuid.toLowerCase() === BLE_CHAR_LED_CMD.toLowerCase()) ?? null;

      // Ask the board how many LEDs it drives and what firmware it runs.
      try {
        const st = await this.device.readCharacteristicForService(BLE_SERVICE_UUID, BLE_CHAR_DEVICE_STATUS);
        if (st?.value) this.deviceStatus = parseDeviceStatus(base64ToBytes(st.value));
      } catch { /* older firmware may not expose status — defaults are fine */ }

      this.startLights();
      this.setStatus('connected', this.device.name ?? 'Piano-Prof');
    } catch (err: any) {
      if (this.status.state !== 'error') this.setStatus('error', err?.message ?? 'Connection failed');
      throw err;
    }
  }

  /** The connected board, so the firmware-update screen can drive OTA on it. */
  get bleDevice(): Device | null { return this.device; }
  get isRecovery(): boolean { return this.recovery; }
  protected get ready() { return !!this.charLed && !!this.device; }
  protected get mtu() { return this.device?.mtu ?? 23; }
  protected send(bytes: Uint8Array) { return this.charLed!.writeWithoutResponse(bytesToBase64(bytes)); }
  dispose() {
    const { device } = this;
    this.keySub?.remove(); this.keySub = null;
    void this.goDark().then(() => {
      this.device = null;
      this.charLed = null;
      return device?.cancelConnection();
    }).catch(() => { /* already disconnected */ });
  }
}

export type HwMode = 'sim' | 'ble';

/** Detach a listener. Returned by every HwFacade `on*` subscription. */
export type Unsubscribe = () => void;

function subscribe<T>(list: T[], cb: T): Unsubscribe {
  list.push(cb);
  return () => {
    const i = list.indexOf(cb);
    if (i >= 0) list.splice(i, 1);
  };
}

/* HW facade — swaps backends behind stable listeners.
   The facade outlives the screens (it is owned by HardwareProvider), so every
   subscription hands back an unsubscribe: a screen that mounts twice used to
   leave its old callbacks attached forever, double-handling every note. */
export class HwFacade {
  backend: PianoBackend = new SimulatorPiano();
  mode: HwMode = 'sim';
  private on: NoteOnCb[] = [];
  private off: NoteOffCb[] = [];
  private pedalCbs: PedalCb[] = [];
  private statusCbs: ((s: HwStatus) => void)[] = [];
  private ledCbs: ((snap: LedSnapshot) => void)[] = [];
  private brightness = 1;
  private palette: [number, number, number][] = [];

  constructor() { this.wire(); }
  private wire() {
    const b = this.backend;
    // A board that was swapped out still reports its own goodbye a moment later;
    // by then it is no longer the one in use.
    const live = () => this.backend === b;
    // A new backend starts with default lights; carry the learner's choices over.
    b.setBrightness(this.brightness);
    b.setPalette(this.palette);
    b.onNoteOn((n, v, t) => { if (live()) this.on.forEach((cb) => cb(n, v, t)); });
    b.onNoteOff((n, rv, t, d) => { if (live()) this.off.forEach((cb) => cb(n, rv, t, d)); });
    b.onPedal((down) => { if (live()) this.pedalCbs.forEach((cb) => cb(down)); });
    b.onStatus((s) => { if (live()) this.statusCbs.forEach((cb) => cb(s)); });
    b.leds.onChange((snap) => { if (live()) this.ledCbs.forEach((cb) => cb(snap)); });
  }
  setMode(mode: HwMode) {
    try { this.backend.ledClear(); this.backend.dispose(); } catch { /* ignore */ }
    this.mode = mode;
    this.backend = mode === 'sim' ? new SimulatorPiano() : Platform.OS === 'web' ? new WebPiano() : new BLEPiano();
    this.wire();
    this.ledCbs.forEach((cb) => cb(this.backend.leds.snapshot()));
  }
  connect() { return this.backend.connect(); }
  onNoteOn(cb: NoteOnCb): Unsubscribe { return subscribe(this.on, cb); }
  onNoteOff(cb: NoteOffCb): Unsubscribe { return subscribe(this.off, cb); }
  onPedal(cb: PedalCb): Unsubscribe { return subscribe(this.pedalCbs, cb); }
  onStatus(cb: (s: HwStatus) => void): Unsubscribe {
    const off = subscribe(this.statusCbs, cb);
    cb(this.backend.status);
    return off;
  }
  onLed(cb: (snap: LedSnapshot) => void): Unsubscribe {
    const off = subscribe(this.ledCbs, cb);
    cb(this.backend.leds.snapshot());
    return off;
  }
  ledSet(l: LedEntry[]) { this.backend.ledSet(l); }
  ledOn(n: string, r: number, g: number, b: number) { this.backend.ledOn(n, r, g, b); }
  ledOff(n: string) { this.backend.ledOff(n); }
  ledOffMany(ns: string[]) { this.backend.ledOffMany(ns); }
  ledClear() { this.backend.ledClear(); }
  ledEffect(e: string, ns: string[]) { this.backend.ledEffect(e, ns); }
  setBrightness(v: number) { this.brightness = v; this.backend.setBrightness(v); }
  setPalette(colors: [number, number, number][]) { this.palette = colors; this.backend.setPalette(colors); }
  /** Light one physical LED by index (calibration only); null clears. */
  calibrateLight(i: number | null) { return this.backend.calibrateLight(i); }
  /** LEDs the connected board drives, or null on the simulator / before status. */
  get ledCount(): number | null { return this.backend.ledCount; }
  /** The live BLE device (null on the simulator) — used by the OTA screen. */
  get bleDevice(): Device | null {
    return this.backend instanceof BLEPiano ? this.backend.bleDevice : null;
  }
  /** True when the connected board runs only the factory recovery image. */
  get isRecovery(): boolean {
    return this.backend instanceof BoardPiano && this.backend.isRecovery;
  }
  chordWindowMs(b: number) { return this.backend.chordWindowMs(b); }
  dispose() { try { this.backend.ledClear(); this.backend.dispose(); } catch { /* ignore */ } }
}
