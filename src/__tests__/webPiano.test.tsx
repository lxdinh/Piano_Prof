// The board from a computer browser, against a stand-in that behaves like Chrome
// and like the board: it only accepts what the real firmware understands.
import { Platform } from 'react-native';
import {
  BLE_CHAR_DEVICE_STATUS, BLE_CHAR_LED_CMD, BLE_CHAR_NOTE_EVENT, BLE_OTA_SERVICE_UUID, BLE_SERVICE_UUID, CMD,
} from '../ble/constants';
import { HwFacade, HwStatus } from '../lesson1/hal';
import { WebPiano } from '../lesson1/webPiano';

class Target {
  private subs = new Map<string, Set<(e: any) => void>>();
  addEventListener(t: string, cb: (e: any) => void) { if (!this.subs.has(t)) this.subs.set(t, new Set()); this.subs.get(t)!.add(cb); }
  removeEventListener(t: string, cb: (e: any) => void) { this.subs.get(t)?.delete(cb); }
  fire(t: string) { [...(this.subs.get(t) ?? [])].forEach((cb) => cb({ target: this })); }
}
class FakeChar extends Target {
  value?: DataView;
  startNotifications = jest.fn(async () => {});
  constructor(private board: FakeBoard, private uuid: string) { super(); }
  async readValue() { return new DataView(new Uint8Array([60, 1, 4, 1]).buffer); }
  async writeValueWithoutResponse(b: Uint8Array) {
    if (this.uuid !== BLE_CHAR_LED_CMD) throw new Error('not a light');
    await this.board.receive(b);
  }
  notify(bytes: number[]) { this.value = new DataView(new Uint8Array(bytes).buffer); this.fire('characteristicvaluechanged'); }
}
/** Draws exactly what the firmware would. */
class FakeBoard extends Target {
  name = 'Piano-Prof-7C';
  strip = new Map<number, string>();
  sizes: number[] = [];
  opened = 0;
  offline = false;
  drop = 0;        // how many writes to lose
  slow = 0;        // ms per write
  busy = 0; mostBusy = 0;
  services = [BLE_SERVICE_UUID, BLE_OTA_SERVICE_UUID];
  chars = new Map<string, FakeChar>();
  gatt = {
    connected: false,
    connect: async () => {
      if (this.offline) throw new Error('Connection attempt failed.');
      this.opened++; this.gatt.connected = true; return this.gatt;
    },
    disconnect: () => { this.gatt.connected = false; },
    getPrimaryService: async (uuid: string) => {
      if (!this.services.includes(uuid)) throw new Error('No Services matching UUID');
      return { getCharacteristic: async (c: string) => {
        if (!this.chars.has(c)) this.chars.set(c, new FakeChar(this, c));
        return this.chars.get(c)!;
      } };
    },
  };
  async receive(b: Uint8Array) {
    this.mostBusy = Math.max(this.mostBusy, ++this.busy);
    if (this.slow) await new Promise((r) => { setTimeout(r, this.slow); });
    this.busy--;
    if (this.drop > 0) { this.drop--; throw new Error('GATT operation failed for unknown reason.'); }
    this.sizes.push(b.length);
    if (b[0] === CMD.CLEAR_ALL) { this.strip.clear(); return; }
    if (b[0] !== CMD.SET_MULTI || b.length !== 2 + b[1] * 4) throw new Error('bad frame');
    for (let i = 0; i < b[1]; i++) {
      const [idx, r, g, bl] = b.slice(2 + i * 4);
      if (r + g + bl) this.strip.set(idx, `${r},${g},${bl}`); else this.strip.delete(idx);
    }
  }
  key(on: boolean, midi: number, vel = 90) { this.chars.get(BLE_CHAR_NOTE_EVENT)!.notify([on ? 1 : 0, midi, vel, 1]); }
  lose() { this.gatt.connected = false; this.fire('gattserverdisconnected'); }
}

const input = (name: string) => ({ name, state: 'connected', onmidimessage: null as null | ((e: any) => void) });
let board: FakeBoard;
const real = Object.getOwnPropertyDescriptor(global, 'navigator');
const browser = (parts: object) => Object.defineProperty(global, 'navigator', { value: parts, configurable: true, writable: true });
const requestDevice = jest.fn(async (_o: object) => board as unknown);
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const listen = (p: WebPiano | HwFacade) => {
  const log: string[] = [];
  p.onNoteOn((n, v) => { log.push(`+${n}@${v}`); });
  p.onNoteOff((n) => { log.push(`-${n}`); });
  return log;
};

beforeEach(() => {
  jest.useFakeTimers();
  board = new FakeBoard();
  requestDevice.mockReset().mockImplementation(async () => board as unknown);
  browser({ bluetooth: { requestDevice } });
});
afterEach(() => { jest.useRealTimers(); if (real) Object.defineProperty(global, 'navigator', real); });

describe('the board from a browser', () => {
  it('asks for the right boards, connects, and reads what the board says', async () => {
    const p = new WebPiano();
    await p.connect();
    expect(p.status).toEqual({ state: 'connected', detail: 'Piano-Prof-7C', lights: true });
    expect(p.ledCount).toBe(60);
    const asked = requestDevice.mock.calls[0][0] as any;
    expect(asked.filters).toContainEqual({ services: [BLE_SERVICE_UUID] });
    expect(asked.optionalServices).toContain(BLE_SERVICE_UUID);
    expect(board.chars.has(BLE_CHAR_DEVICE_STATUS)).toBe(true);
  });

  it('hears keys and lights the strip, in writes small enough for any computer', async () => {
    const p = new WebPiano();
    const log = listen(p);
    await p.connect();
    board.key(true, 60, 77); board.key(false, 60);
    expect(log).toEqual(['+C4@77', '-C4']);
    p.ledSet(['C4', 'D4', 'E4', 'F4', 'G4', 'A4'].map((note) => ({ note, r: 0, g: 200, b: 0 })));
    await pass(400);
    expect([...board.strip]).toEqual([24, 26, 28, 29, 31, 33].map((i) => [i, '0,200,0']));
    expect(Math.max(...board.sizes)).toBeLessThanOrEqual(20);
    p.ledOffMany(['C4', 'D4', 'E4', 'F4', 'G4', 'A4']);
    await pass(500);
    expect(board.strip.size).toBe(0);
  });

  it('ends on the right colours over a slow link, one write at a time', async () => {
    board.slow = 30;
    const p = new WebPiano();
    await p.connect();
    p.ledEffect('celebration', []);
    await pass(2100);
    p.ledOn('C4', 255, 0, 0);
    await pass(2500);
    expect(board.mostBusy).toBe(1);
    expect([...board.strip]).toEqual([[24, '255,0,0']]);
  });

  it('sends a light again if the message got lost', async () => {
    const p = new WebPiano();
    await p.connect();
    p.ledOn('C4', 0, 255, 0);
    await pass(130);
    board.drop = 3;
    await pass(600);
    expect(board.strip.get(24)).toBe('0,255,0');
  });

  it('gets a dropped strip back by itself, with the lights that should be on', async () => {
    const p = new WebPiano();
    const log = listen(p);
    await p.connect();
    p.ledOn('C4', 0, 255, 0);
    await pass(300);
    board.strip.clear(); board.offline = true; board.lose();
    await pass(1000);
    expect(p.status.detail).toBe('Reconnecting');
    board.offline = false;
    await pass(1500);
    expect(p.status.state).toBe('connected');
    p.ledOn('D4', 0, 255, 0);
    await pass(300);
    expect([...board.strip.keys()].sort()).toEqual([24, 26]);
    board.key(true, 62);
    expect(log).toEqual(['+D4@90']);          // heard once, not once per connection
  });

  it('says so when it cannot be got back', async () => {
    const p = new WebPiano();
    await p.connect();
    board.offline = true; board.lose();
    await pass(7000);
    expect(p.status).toMatchObject({ state: 'disconnected', detail: 'Connection lost' });
  });

  it('leaves the strip dark', async () => {
    const p = new WebPiano();
    await p.connect();
    p.ledOn('C4', 0, 255, 0);
    await pass(300);
    p.dispose();
    await pass(100);
    expect(board.strip.size).toBe(0);
    expect(board.gatt.connected).toBe(false);
  });

  it('explains a board that has no software yet', async () => {
    board.services = [BLE_OTA_SERVICE_UUID];
    const p = new WebPiano();
    await expect(p.connect()).rejects.toThrow('software installed');
    expect(p.status.state).toBe('error');
  });
});

describe('a piano on a USB cable', () => {
  const usb = (inputs: any[]) => {
    const access = { inputs: new Map(inputs.map((i, n) => [String(n), i])), onstatechange: null as null | (() => void) };
    return { access, requestMIDIAccess: jest.fn(async () => access) };
  };

  it('is enough on its own when no strip is picked', async () => {
    const roland = input('Roland FP-10');
    const { requestMIDIAccess } = usb([roland]);
    requestDevice.mockRejectedValue(new Error('User cancelled the requestDevice() chooser.'));
    browser({ bluetooth: { requestDevice }, requestMIDIAccess });
    const p = new WebPiano();
    const log = listen(p);
    await p.connect();
    expect(p.status).toEqual({ state: 'connected', detail: 'Roland FP-10', lights: false });
    roland.onmidimessage!({ data: new Uint8Array([0x90, 60, 64]) });
    roland.onmidimessage!({ data: new Uint8Array([0x90, 60, 0]) });   // how many pianos say "off"
    roland.onmidimessage!({ data: new Uint8Array([0xfe]) });
    expect(log).toEqual(['+C4@64', '-C4']);
  });

  it('reports the real reason when there is neither', async () => {
    requestDevice.mockRejectedValue(new Error('User cancelled the requestDevice() chooser.'));
    const p = new WebPiano();
    await expect(p.connect()).rejects.toThrow('cancelled');
    expect(p.status).toMatchObject({ state: 'error', detail: 'User cancelled the requestDevice() chooser.' });
  });

  it('together with the board, one press counts once', async () => {
    const roland = input('Roland FP-10');
    const { requestMIDIAccess } = usb([roland]);
    browser({ bluetooth: { requestDevice }, requestMIDIAccess });
    const p = new WebPiano();
    const log = listen(p);
    await p.connect();
    await pass(0);
    for (let i = 0; i < 2; i++) {
      roland.onmidimessage!({ data: new Uint8Array([0x90, 60, 64]) });
      await pass(15); board.key(true, 60, 64);
      await pass(200); roland.onmidimessage!({ data: new Uint8Array([0x80, 60, 0]) });
      await pass(15); board.key(false, 60);
      await pass(200);
    }
    expect(log).toEqual(['+C4@64', '-C4', '+C4@64', '-C4']);
  });
});

it('in a browser, "my piano" uses the browser; a swapped-out board stays quiet', async () => {
  const os = Platform.OS;
  Platform.OS = 'web';
  try {
    const hw = new HwFacade();
    const seen: HwStatus['state'][] = [];
    hw.onStatus((s) => { seen.push(s.state); });
    hw.setMode('ble');
    await hw.connect();
    expect(hw.backend).toBeInstanceOf(WebPiano);
    hw.setMode('sim');
    board.lose();
    await pass(8000);
    expect(seen).toEqual(['sim', 'idle', 'connecting', 'connecting', 'connected', 'sim']);
  } finally { Platform.OS = os; }
});
