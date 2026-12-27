import { friendlyBleError } from '../ble/friendlyError';

describe('friendlyBleError', () => {
  it.each([
    ['Bluetooth permission is off — allow it in Settings, then reconnect.', /isn't allowed/],
    ['Device is not authorized to use BluetoothLE', /isn't allowed/],
    ['BluetoothLE is powered off', /Bluetooth is off/],
    ['BluetoothLE is unsupported on this device', /doesn't have Bluetooth/],
    ['Connection lost', /dropped the connection/],
    ['Device 7C:DF was disconnected', /dropped the connection/],
    ['No board found — is it powered on?', /couldn't find/],
    [undefined, /couldn't find/],
  ])('%s', (raw, expected) => { expect(friendlyBleError(raw as string)).toMatch(expected); });
});
