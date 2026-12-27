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

describe('friendlyBleError on a computer', () => {
  // What Chrome really says in each case.
  it.each([
    ['This browser has no Bluetooth', /Chrome or Edge/],
    ['User cancelled the requestDevice() chooser.', /No light strip was picked/],
    ['Bluetooth adapter not available.', /Bluetooth is off/],
    ["Failed to execute 'requestDevice' on 'Bluetooth': Must be handling a user gesture to show a permission request.", /Press the button again/],
    ['GATT Server is disconnected. Cannot retrieve services. (Re)connect first with `device.gatt.connect`.', /dropped the connection/],
    ['Connection attempt failed.', /dropped the connection/],
    ['The board needs its software installed', /phone app/],
  ])('%s', (raw, expected) => {
    expect(friendlyBleError(raw, true)).toMatch(expected);
    expect(friendlyBleError(raw, true)).not.toMatch(/your phone/);
  });
});
