// Piano Professor — a real piano, from a browser on a computer.
//
// Same board and same messages as in the phone app, carried by the browser's own
// Bluetooth ("Web Bluetooth": Chrome and Edge on a computer or Android). The
// browser shows a list and the person picks the strip; a page cannot scan by itself.
//
// Keys can also come straight from a piano on a USB cable to this computer ("Web
// MIDI"). Some set-ups have both, so a key heard twice is only counted once.
import {
  BLE_CHAR_DEVICE_STATUS, BLE_CHAR_LED_CMD, BLE_CHAR_NOTE_EVENT,
  BLE_DEVICE_NAME_PREFIX, BLE_OTA_SERVICE_UUID, BLE_SERVICE_UUID,
} from '../ble/constants';
import { parseDeviceStatus } from '../ble/protocol';
import { BoardPiano } from './backend';

/* The small part of both browser features used here; TypeScript's own page types
   do not include Web Bluetooth. */
interface GattChar extends EventTarget {
  value?: DataView;
  readValue(): Promise<DataView>;
  writeValueWithoutResponse(v: Uint8Array): Promise<void>;
  startNotifications(): Promise<unknown>;
}
interface GattService { getCharacteristic(uuid: string): Promise<GattChar>; }
interface GattServer {
  connected: boolean;
  connect(): Promise<GattServer>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<GattService>;
}
interface BtDevice extends EventTarget { name?: string; gatt?: GattServer; }
interface Bluetooth { requestDevice(o: object): Promise<BtDevice>; }
interface MidiIn { name?: string | null; state?: string; onmidimessage: ((e: { data?: Uint8Array | null }) => void) | null; }
interface MidiAccess { inputs: Map<string, MidiIn>; onstatechange: (() => void) | null; }

const nav = () => (typeof navigator === 'undefined' ? {} : navigator) as unknown as {
  bluetooth?: Bluetooth; requestMIDIAccess?: () => Promise<MidiAccess>;
};
const bytesOf = (v: DataView) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
const wait = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

/** The browser does not say how much fits in one write. This much always does. */
const SAFE_MTU = 23;
/** The same key from two cables arrives within this long of itself. */
const SAME_PRESS_MS = 150;
/** Waits before each try to get a dropped strip back. */
const RETRY_MS = [300, 1500, 4000];

type Source = 'board' | 'usb';

export class WebPiano extends BoardPiano {
  private device: BtDevice | null = null;
  private led: GattChar | null = null;
  private midi: MidiAccess | null = null;
  private held = new Map<number, { by: Source; at: number }>();
  private from: Source = 'board';
  private gone = false;

  constructor() { super(); this.setStatus('idle', 'Not connected'); }

  protected get ready() { return !!this.led; }
  protected get mtu() { return SAFE_MTU; }
  protected send(bytes: Uint8Array) { return this.led!.writeValueWithoutResponse(bytes); }

  async connect() {
    this.setStatus('connecting', 'Choosing');
    try {
      const { bluetooth } = nav();
      if (!bluetooth) throw new Error('This browser has no Bluetooth');
      // Straight after the click: the browser refuses to show its list otherwise.
      const device = await bluetooth.requestDevice({
        filters: [
          { services: [BLE_SERVICE_UUID] }, { services: [BLE_OTA_SERVICE_UUID] },
          { namePrefix: BLE_DEVICE_NAME_PREFIX },
        ],
        optionalServices: [BLE_SERVICE_UUID, BLE_OTA_SERVICE_UUID],
      });
      if (this.gone) return;
      this.device?.removeEventListener('gattserverdisconnected', this.onLost);
      this.device = device;
      device.addEventListener('gattserverdisconnected', this.onLost);
      await this.link();
      void this.listenToUsb();
    } catch (err: any) {
      // No strip, but a piano on a USB cable is enough to take the lesson.
      const name = await this.listenToUsb();
      if (name) { this.setStatus('connected', name, false); return; }
      this.setStatus('error', err?.message ?? 'Connection failed');
      throw err;
    }
  }

  /** Open the chosen board: lights, key presses, and what it says about itself. */
  private async link() {
    const { device } = this;
    if (!device?.gatt) throw new Error('No board found');
    this.setStatus('connecting', `Connecting to ${device.name ?? 'your light strip'}`);
    const gatt = await device.gatt.connect();
    let svc: GattService;
    try {
      svc = await gatt.getPrimaryService(BLE_SERVICE_UUID);
    } catch (err) {
      const recovery = await gatt.getPrimaryService(BLE_OTA_SERVICE_UUID).then(() => true, () => false);
      if (!recovery) throw err;
      this.release();
      throw new Error('The board needs its software installed');
    }
    const notes = await svc.getCharacteristic(BLE_CHAR_NOTE_EVENT);
    notes.removeEventListener('characteristicvaluechanged', this.onNotes);
    notes.addEventListener('characteristicvaluechanged', this.onNotes);
    await notes.startNotifications();
    const led = await svc.getCharacteristic(BLE_CHAR_LED_CMD);
    try {
      const st = await svc.getCharacteristic(BLE_CHAR_DEVICE_STATUS);
      this.deviceStatus = parseDeviceStatus(bytesOf(await st.readValue()));
    } catch { /* older firmware may not say; the defaults are fine */ }
    if (this.gone) { gatt.disconnect(); return; }
    this.led = led;
    this.startLights();
    this.setStatus('connected', device.name ?? 'Light strip');
  }
  private onNotes = (e: Event) => {
    const v = (e.target as GattChar).value;
    if (!v) return;
    this.from = 'board';
    this.onNoteFrame(bytesOf(v));
  };
  /** Out of range or a loose plug: try to get it back without bothering anyone. */
  private onLost = async () => {
    this.led = null;
    this.stopLights();
    this.held.clear();
    if (this.gone || this.status.state !== 'connected') return;
    const { device } = this;
    for (const ms of RETRY_MS) {
      this.setStatus('connecting', 'Reconnecting');
      // eslint-disable-next-line no-await-in-loop
      await wait(ms);
      if (this.gone || this.device !== device) return;
      // eslint-disable-next-line no-await-in-loop
      if (await this.link().then(() => true, () => false)) return;
    }
    this.setStatus('disconnected', 'Connection lost');
  };

  /** Listen to pianos on a USB cable. Gives the name of one, or null if there is none. */
  private async listenToUsb(): Promise<string | null> {
    try {
      if (!this.midi) {
        const ask = nav().requestMIDIAccess;
        if (!ask) return null;
        this.midi = await ask.call(navigator);
      }
    } catch { return null; } // said no; the board may still send the keys
    const { midi } = this;
    if (this.gone) { this.release(); return null; }
    const attach = () => midi.inputs.forEach((input) => { input.onmidimessage = (e) => { if (e.data) this.onMidi(e.data); }; });
    midi.onstatechange = attach; // plugged in later
    attach();
    const first = [...midi.inputs.values()].find((i) => i.state !== 'disconnected');
    return first ? first.name || 'Piano on USB' : null;
  }
  private onMidi(d: Uint8Array) {
    const kind = d[0] & 0xf0;
    this.from = 'usb';
    if (kind === 0x90 && d[2] > 0) this.emitOn(d[1], d[2]);
    else if (kind === 0x80 || kind === 0x90) this.emitOff(d[1], kind === 0x80 ? d[2] : 0);
    else if (kind === 0xb0 && d[1] === 64) this.emitPedal(d[2] >= 64);
  }

  protected emitOn(midi: number, vel: number) {
    const cur = this.held.get(midi);
    if (cur && cur.by !== this.from && Date.now() - cur.at < SAME_PRESS_MS) return;
    this.held.set(midi, { by: this.from, at: Date.now() });
    super.emitOn(midi, vel);
  }
  protected emitOff(midi: number, relVel = 0) {
    const cur = this.held.get(midi);
    if (!cur || cur.by !== this.from) return;
    this.held.delete(midi);
    super.emitOff(midi, relVel);
  }

  private release() {
    this.stopLights();
    this.led = null;
    this.device?.removeEventListener('gattserverdisconnected', this.onLost);
    try { this.device?.gatt?.disconnect(); } catch { /* already gone */ }
    this.device = null;
    if (this.gone && this.midi) {
      this.midi.onstatechange = null;
      this.midi.inputs.forEach((i) => { i.onmidimessage = null; });
    }
  }
  dispose() {
    this.gone = true;
    void this.goDark().then(() => this.release());
  }
}
